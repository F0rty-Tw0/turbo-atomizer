import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ExecDeps } from '../../exec/common/exec-deps.type.ts';
import { runExec } from '../../exec/domain-logic/exec.ts';
import { getRunner } from '../../shared/runner/domain-logic/runner-registry.ts';
import { runnerEntriesOf } from '../../shared/runner/utils/runner-entries.util.ts';
import { supervisorRunnerArgs } from '../../shared/runner/utils/supervisor-runner-args.util.ts';
import type { ServerLease } from '../../shared/server/common/server-lease.type.ts';
import type { FixtureCopy } from '../../test/common/fixture-copy.type.ts';
import { copyFixture } from '../../test/utils/fixture-copy.spec.util.ts';
import { ServerFailedException } from '../common/server-failed.exception.ts';
import type { StaticServer } from '../test/common/server.type.ts';
import { freePort, isAlive, startStaticServer, waitUntil } from '../test/utils/static-server.spec.util.ts';
import { killSupervisor, startedPids } from '../test/utils/supervisor-cleanup.spec.util.ts';
import { lockPathOf } from '../utils/rendezvous-path.util.ts';
import { ownRendezvousPath } from './rendezvous.ts';
import { ensureServer } from './server-lease.ts';

const SOURCE_DIR = join(import.meta.dirname, '../..');
const SUPERVISOR_PATH = join(SOURCE_DIR, 'supervisor.ts');
const CONFIG_FILE = 'vitest.config.ts';
const SPEC_FILE = 'src/server.spec.ts';
const TASK_ARGV = [SPEC_FILE, SPEC_FILE, `--config=${CONFIG_FILE}`, '--atomizer-runner=vitest'];
const RUNNER_ARGS = supervisorRunnerArgs('vitest');
const IDLE_MS = 500;
const STOP_GRACE_MS = 6000;
const CASE_TIMEOUT_MS = 30_000;
const CONCURRENT_EXECS = 5;

const lease = async (packageDir: string, configFile = CONFIG_FILE): Promise<ServerLease> => {
  return ensureServer(packageDir, configFile, SUPERVISOR_PATH, RUNNER_ARGS);
};

const failureOf = async (request: Promise<unknown>): Promise<unknown> => {
  return request.then(
    (): undefined => undefined,
    (reason: unknown): unknown => reason
  );
};

const execDeps = (): ExecDeps => {
  const entries = runnerEntriesOf(SOURCE_DIR, 'ts');
  const deps: ExecDeps = { atomizerArgs: undefined, ensureServer: lease, runner: getRunner('vitest', entries) };

  return deps;
};

describe('FEATURE: server lease of a vitest package', { timeout: CASE_TIMEOUT_MS }, (): void => {
  let copy: FixtureCopy;
  let port = '';

  const readRuns = async (): Promise<string | undefined> => {
    return readFile(join(copy.directory, '.atomizer/runs.log'), 'utf8').catch((): undefined => undefined);
  };

  const supervisorExited = async (): Promise<boolean> => {
    const socketPath = ownRendezvousPath(copy.directory);
    const lockPath = lockPathOf(socketPath);

    return waitUntil((): boolean => !existsSync(lockPath), IDLE_MS + STOP_GRACE_MS);
  };

  beforeEach(async (): Promise<void> => {
    copy = await copyFixture('vitest-server-config');
    port = String(await freePort());
    vi.stubEnv('ATOMIZER_FIXTURE_PORT', port);
    vi.stubEnv('ATOMIZER_FIXTURE_SERVER', 'ok');
  });

  afterEach(async (): Promise<void> => {
    vi.unstubAllEnvs();
    await killSupervisor(copy.directory);
    await copy.dispose();
  });

  describe('GIVEN a server that prints a variable set by the config', (): void => {
    it('WHEN it is leased THEN the value is in the lease env', async (): Promise<void> => {
      vi.stubEnv('ATOMIZER_FIXTURE_SERVER', 'captured-env');

      const held = await lease(copy.directory);

      held.release();

      expect(held.env).toStrictEqual({ ['FROM_CONFIG']: 'set-by-config' });
    });
  });

  describe('GIVEN a server with a url and a wait pattern', (): void => {
    beforeEach((): void => {
      vi.stubEnv('ATOMIZER_FIXTURE_SERVER', 'url-wait');
    });

    it('WHEN it is leased THEN the captured port is in the lease env', async (): Promise<void> => {
      const held = await lease(copy.directory);

      held.release();

      expect(held.env).toStrictEqual({ ['SERVED_PORT']: port });
    });

    it('WHEN a file task runs THEN its test gets the port, and only the supervisor starts a server', async (): Promise<void> => {
      const code = await runExec(TASK_ARGV, copy.directory, execDeps());
      const pids = await startedPids(copy.directory);

      expect(code).toBe(0);
      await expect(readRuns()).resolves.toBe(`SERVED_PORT=${port}\n`);
      expect(pids).toHaveLength(1);
    });
  });

  describe('GIVEN a server with a url', (): void => {
    it('WHEN 5 execs lease at once THEN the server process starts exactly once', async (): Promise<void> => {
      const requests = Array.from({ length: CONCURRENT_EXECS }, async (): Promise<ServerLease> => lease(copy.directory));

      const leases = await Promise.all(requests);

      leases.forEach((held): void => held.release());

      await expect(startedPids(copy.directory)).resolves.toHaveLength(1);
    });

    it('WHEN every lease is released THEN the server pid is gone within idleMs + 6 s', async (): Promise<void> => {
      const leases = await Promise.all([lease(copy.directory), lease(copy.directory)]);
      const [pid = 0] = await startedPids(copy.directory);
      const wasAlive = isAlive(pid);

      leases.forEach((held): void => held.release());

      const isGone = await waitUntil((): boolean => !isAlive(pid), IDLE_MS + STOP_GRACE_MS);

      expect(wasAlive).toBe(true);
      expect(isGone).toBe(true);
    });
  });

  describe('GIVEN a server already running on the port and reuseExistingServer unset', (): void => {
    let existing: StaticServer;

    beforeEach(async (): Promise<void> => {
      existing = await startStaticServer(['--port', port]);
    });

    afterEach(async (): Promise<void> => {
      await existing.stop();
    });

    it('WHEN it is leased and released THEN it is reused and still alive after the supervisor exits', async (): Promise<void> => {
      const held = await lease(copy.directory);

      held.release();

      const hasExited = await supervisorExited();

      expect(hasExited).toBe(true);
      expect(existsSync(join(copy.directory, '.atomizer/starts.log'))).toBe(false);
      expect(isAlive(existing.pid)).toBe(true);
    });
  });

  describe('GIVEN a server command that exits 1', (): void => {
    beforeEach((): void => {
      vi.stubEnv('ATOMIZER_FIXTURE_SERVER', 'exit1');
    });

    it('WHEN 3 execs lease at once THEN every one rejects with the log tail', async (): Promise<void> => {
      const requests = Array.from({ length: 3 }, async (): Promise<unknown> => failureOf(lease(copy.directory)));

      const failures = await Promise.all(requests);

      for (const failure of failures) {
        expect(failure).toBeInstanceOf(ServerFailedException);
        expect(failure).toHaveProperty('logTail', expect.stringContaining('fixture server failed'));
      }
    });

    it('WHEN a file task runs THEN it rejects and no test runs', async (): Promise<void> => {
      const failure = await failureOf(runExec(TASK_ARGV, copy.directory, execDeps()));

      expect(failure).toBeInstanceOf(ServerFailedException);
      expect(failure).toHaveProperty('logTail', expect.stringContaining('fixture server failed'));
      await expect(readRuns()).resolves.toBeUndefined();
    });
  });

  describe.each(['none', 'wait-only'])('GIVEN the unshareable server "%s"', (kind): void => {
    it('WHEN it is leased THEN it is refused and nothing starts', async (): Promise<void> => {
      vi.stubEnv('ATOMIZER_FIXTURE_SERVER', kind);

      await expect(lease(copy.directory)).rejects.toThrow('neither url nor port');
      await expect(startedPids(copy.directory)).resolves.toStrictEqual([]);
    });
  });

  describe('GIVEN a config that throws', (): void => {
    it('WHEN a server is leased THEN the error names the config and carries the list output', async (): Promise<void> => {
      vi.stubEnv('ATOMIZER_FIXTURE_SERVER', 'throws');

      const failure = await failureOf(lease(copy.directory));

      expect(failure).toBeInstanceOf(ServerFailedException);
      expect(failure).toHaveProperty('details', expect.stringContaining(CONFIG_FILE));
      expect(failure).toHaveProperty('logTail', expect.stringContaining('fixture config broke'));
    });
  });
});
