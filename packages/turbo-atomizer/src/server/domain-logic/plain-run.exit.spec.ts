import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { WaitFact } from '../../shared/atomizer/common/atomizer.type.ts';
import type { VitestServerFact } from '../../shared/vitest/common/vitest-provided.type.ts';
import { fixtureDirectory } from '../../test/utils/fixture-copy.spec.util.ts';
import { isAlive, startStaticServer, waitUntil } from '../test/utils/static-server.spec.util.ts';
import { startedPids } from '../test/utils/supervisor-cleanup.spec.util.ts';

const EXIT_SCRIPT = join(import.meta.dirname, '../test/fixtures/exit-plain-run.mjs');
const SERVER_SCRIPT = join(fixtureDirectory('server-config'), 'static-server.mjs');
const COMMAND = `node "${SERVER_SCRIPT}" --ignore-sigterm --starts-log .atomizer/starts.log`;
const STOP_TIMEOUT_MS = 3000;

/** Longer than any case here, so only a kill at the exit can end the server in time. */
const gracefulShutdown = { signal: 'SIGTERM', timeout: 60_000 } as const;
const READY_PATTERN = { flags: '', source: 'ready on' };
const NEVER_PATTERN = { flags: '', source: 'never printed' };
const READY: WaitFact = { stdout: READY_PATTERN };
const NEVER: WaitFact = { stdout: NEVER_PATTERN };
const STUBBORN: VitestServerFact = { command: COMMAND, gracefulShutdown, wait: READY };
const NEVER_READY: VitestServerFact = { ...STUBBORN, wait: NEVER };

describe('FEATURE: exit of a plain run', { timeout: 30_000 }, (): void => {
  let directory = '';

  /** A process that starts `facts` and ends itself with `process.exit(3)`. */
  const runAndExit = async (facts: VitestServerFact[], when: string): Promise<unknown> => {
    const args = [EXIT_SCRIPT, JSON.stringify(facts), when];
    const child = spawn(process.execPath, args, { cwd: directory, stdio: ['ignore', 'ignore', 'inherit'] });
    const event = await once(child, 'exit');
    const code: unknown = event[0];

    return code;
  };

  beforeEach(async (): Promise<void> => {
    directory = await mkdtemp(join(tmpdir(), 'atomizer-exit-'));
    await mkdir(join(directory, '.atomizer'));
  });

  afterEach(async (): Promise<void> => {
    const pids = await startedPids(directory);

    pids.filter(isAlive).forEach((pid): boolean => process.kill(pid, 'SIGKILL'));
    await rm(directory, { force: true, recursive: true });
  });

  describe('GIVEN servers that only SIGKILL ends', (): void => {
    it.each([
      ['while the teardown is stopping them', 'stopping', [STUBBORN, STUBBORN]],
      ['without a teardown', 'running', [STUBBORN, STUBBORN]],
      ['before the first one is ready', 'starting', [NEVER_READY]]
    ])('WHEN the process exits %s THEN none is left', async (_name, when, facts): Promise<void> => {
      const code = await runAndExit(facts, when);
      const pids = await startedPids(directory);
      const areStopped = await waitUntil((): boolean => !pids.some(isAlive), STOP_TIMEOUT_MS);

      expect(code).toBe(3);
      expect(pids).toHaveLength(facts.length);
      expect(areStopped).toBe(true);
    });
  });

  describe('GIVEN a server that was already running', (): void => {
    it('WHEN the process that reuses it exits THEN it is still running', async (): Promise<void> => {
      const existing = await startStaticServer([]);
      const url = `http://127.0.0.1:${String(existing.port)}/index.html`;
      const reused: VitestServerFact = { command: COMMAND, reuseExistingServer: true, url };

      const code = await runAndExit([reused, STUBBORN], 'running');
      const isRunning = isAlive(existing.pid);

      await existing.stop();

      expect(code).toBe(3);
      expect(isRunning).toBe(true);
    });
  });
});
