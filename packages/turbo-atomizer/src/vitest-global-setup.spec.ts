import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { StaticServer } from './server/test/common/server.type.ts';
import { freePorts, isAlive, startStaticServer, waitUntil } from './server/test/utils/static-server.spec.util.ts';
import { killSupervisor, startedPids } from './server/test/utils/supervisor-cleanup.spec.util.ts';
import type { FixtureCopy } from './test/common/fixture-copy.type.ts';
import type { VitestRunResult } from './test/common/vitest-run.type.ts';
import { copyFixture } from './test/utils/fixture-copy.spec.util.ts';
import { startVitest } from './test/utils/vitest-run.spec.util.ts';

const RUN_TIMEOUT_MS = 60_000;
const STOP_TIMEOUT_MS = 5000;
const SPEC_FILE = 'src/server.spec.ts';

describe('FEATURE: vitest global setup', { timeout: RUN_TIMEOUT_MS }, (): void => {
  let copy: FixtureCopy;
  let env: Record<string, string>;
  let port = '';

  const runPlain = async (extraEnv: Record<string, string>): Promise<VitestRunResult> => {
    return startVitest(copy.directory, ['run', SPEC_FILE], { ...env, ...extraEnv }).finished;
  };

  const readRuns = async (): Promise<string | undefined> => {
    return readFile(join(copy.directory, '.atomizer/runs.log'), 'utf8').catch((): undefined => undefined);
  };

  const areStopped = async (pids: number[]): Promise<boolean> => waitUntil((): boolean => !pids.some(isAlive), STOP_TIMEOUT_MS);

  beforeEach(async (): Promise<void> => {
    const [first, second] = await freePorts(2);

    copy = await copyFixture('vitest-server-config');
    port = String(first);
    env = { ['ATOMIZER_FIXTURE_PORT']: port, ['ATOMIZER_FIXTURE_PORT2']: String(second) };

    await mkdir(join(copy.directory, '.atomizer'));
  });

  afterEach(async (): Promise<void> => {
    await killSupervisor(copy.directory);
    await copy.dispose();
  });

  describe('GIVEN a web server with a url and a free port', (): void => {
    it('WHEN a plain run passes THEN the server answered, printed nothing and is stopped', async (): Promise<void> => {
      const { code, output } = await runPlain({});
      const pids = await startedPids(copy.directory);

      expect(code, output).toBe(0);
      expect(pids).toHaveLength(1);
      expect(output).not.toContain('ready on');
      await expect(areStopped(pids)).resolves.toBe(true);
    });

    it('WHEN a test of a plain run fails THEN it exits 1 and the server is stopped', async (): Promise<void> => {
      const { code } = await runPlain({ ['ATOMIZER_FIXTURE_FAIL']: '1' });
      const pids = await startedPids(copy.directory);

      expect(code).toBe(1);
      expect(pids).toHaveLength(1);
      await expect(areStopped(pids)).resolves.toBe(true);
    });

    it('WHEN it runs as a file task THEN no server is started, because exec leases it', async (): Promise<void> => {
      const { code } = await runPlain({ ['TURBO_ATOMIZER']: '1' });
      const pids = await startedPids(copy.directory);

      expect(code).toBe(1);
      await expect(readRuns()).resolves.toBe('SERVED_PORT=\n');
      expect(pids).toStrictEqual([]);
    });
  });

  describe('GIVEN a web server with a relative cwd, and vitest started in another folder than the one of its config', (): void => {
    it('WHEN a plain run starts it THEN the cwd starts at the folder of the config', async (): Promise<void> => {
      const runDir = join(copy.directory, 'src');

      await mkdir(join(runDir, '.atomizer'));

      const args = ['run', '--config', '../vitest.config.ts', 'server.spec.ts'];
      const { code, output } = await startVitest(runDir, args, { ...env, ['ATOMIZER_FIXTURE_SERVER']: 'src-cwd' }).finished;
      const pids = await startedPids(copy.directory);

      expect(code, output).toBe(0);
      expect(pids).toHaveLength(1);
      await expect(areStopped(pids)).resolves.toBe(true);
    });
  });

  describe('GIVEN a second web server that needs the first', (): void => {
    it('WHEN a plain run starts them THEN the first was ready before the second started, and both are stopped', async (): Promise<void> => {
      const { code, output } = await runPlain({ ['ATOMIZER_FIXTURE_SERVER']: 'two' });
      const pids = await startedPids(copy.directory);

      expect(code, output).toBe(0);
      expect(pids).toHaveLength(2);
      await expect(areStopped(pids)).resolves.toBe(true);
    });
  });

  describe('GIVEN a server that already answers on the url', (): void => {
    let existing: StaticServer;

    beforeEach(async (): Promise<void> => {
      existing = await startStaticServer(['--port', port]);
    });

    afterEach(async (): Promise<void> => {
      await existing.stop();
    });

    it('WHEN reuseExistingServer is on THEN a plain run uses it and leaves it running', async (): Promise<void> => {
      const { code, output } = await runPlain({ ['ATOMIZER_FIXTURE_REUSE']: '1' });
      const pids = await startedPids(copy.directory);

      expect(code, output).toBe(0);
      expect(pids).toStrictEqual([]);
      expect(isAlive(existing.pid)).toBe(true);
    });

    it('WHEN reuseExistingServer is unset THEN a plain run fails, names the url, runs no test and leaves it running', async (): Promise<void> => {
      const { code, output } = await runPlain({});

      expect(code).toBe(1);
      expect(output).toContain(`http://127.0.0.1:${port}/index.html is already in use`);
      await expect(readRuns()).resolves.toBeUndefined();
      expect(isAlive(existing.pid)).toBe(true);
    });
  });

  describe('GIVEN a web server that does not become ready', (): void => {
    it('WHEN it is the only one THEN a plain run fails with its log tail and runs no test', async (): Promise<void> => {
      const { code, output } = await runPlain({ ['ATOMIZER_FIXTURE_SERVER']: 'exit1' });

      expect(code).toBe(1);
      expect(output).toContain('fixture server failed');
      await expect(readRuns()).resolves.toBeUndefined();
    });

    it('WHEN one before it is up THEN a plain run fails and that one is stopped', async (): Promise<void> => {
      const { code } = await runPlain({ ['ATOMIZER_FIXTURE_SERVER']: 'second-fails' });
      const pids = await startedPids(copy.directory);

      expect(code).toBe(1);
      expect(pids).toHaveLength(1);
      await expect(areStopped(pids)).resolves.toBe(true);
    });
  });

  describe('GIVEN a web server with a wait pattern', (): void => {
    it.each(['wait-only', 'url-wait'])(
      'WHEN a plain run starts %s THEN the tests get the captured port',
      async (kind): Promise<void> => {
        const { code, output } = await runPlain({ ['ATOMIZER_FIXTURE_SERVER']: kind });

        expect(code, output).toBe(0);
        await expect(readRuns()).resolves.toBe(`SERVED_PORT=${port}\n`);
      }
    );
  });

  describe('GIVEN a web server without url, port and wait', (): void => {
    it(
      'WHEN a plain run starts it THEN the tests run without waiting for the server timeout',
      async (): Promise<void> => {
        const { code, output } = await runPlain({ ['ATOMIZER_FIXTURE_SERVER']: 'none' });

        expect(code, output).toBe(0);
        await expect(readRuns()).resolves.toBe('SERVED_PORT=\n');
      },
      RUN_TIMEOUT_MS / 2
    );
  });
});
