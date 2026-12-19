import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { freePorts, isAlive, waitUntil } from './server/test/utils/static-server.spec.util.ts';
import { killSupervisor, startedPids } from './server/test/utils/supervisor-cleanup.spec.util.ts';
import type { FixtureCopy } from './test/common/fixture-copy.type.ts';
import type { VitestRun } from './test/common/vitest-run.type.ts';
import { copyFixture } from './test/utils/fixture-copy.spec.util.ts';
import { startVitest } from './test/utils/vitest-run.spec.util.ts';

const IS_WINDOWS = process.platform === 'win32';
const RUN_TIMEOUT_MS = 60_000;
const STOP_TIMEOUT_MS = 5000;
const SPEC_FILE = 'src/server.spec.ts';
const POLL = { interval: 50, timeout: 30_000 };
const EXITS = [
  ['SIGINT', 130],
  ['SIGTERM', 143]
] as const;

// Ctrl-C on Windows is not covered by a test: there `child.kill` ends the process without a signal.
describe.skipIf(IS_WINDOWS)('FEATURE: vitest global setup on signals, reruns and exits', { timeout: RUN_TIMEOUT_MS }, (): void => {
  let copy: FixtureCopy;
  let env: Record<string, string>;
  let run: VitestRun | undefined;

  const linesOf = async (file: string): Promise<string[]> => {
    const text = await readFile(join(copy.directory, '.atomizer', file), 'utf8').catch((): string => '');

    return text.split('\n').filter(Boolean);
  };

  const waitForLines = async (file: string, count: number): Promise<void> => {
    await vi.waitFor(async (): Promise<void> => expect(await linesOf(file)).toHaveLength(count), POLL);
  };

  const areStopped = async (pids: number[]): Promise<boolean> => waitUntil((): boolean => !pids.some(isAlive), STOP_TIMEOUT_MS);

  beforeEach(async (): Promise<void> => {
    const [first, second] = await freePorts(2);

    copy = await copyFixture('vitest-server-config');
    env = { ['ATOMIZER_FIXTURE_PORT']: String(first), ['ATOMIZER_FIXTURE_PORT2']: String(second) };
    run = undefined;

    await mkdir(join(copy.directory, '.atomizer'));
  });

  afterEach(async (): Promise<void> => {
    run?.child.kill('SIGKILL');
    await run?.finished;
    await killSupervisor(copy.directory);
    await copy.dispose();
  });

  describe('GIVEN a plain run with a test in progress and a server that only SIGKILL ends', (): void => {
    it.each(EXITS)('WHEN %s arrives THEN the server is stopped and the exit code is %i', async (signal, exitCode): Promise<void> => {
      run = startVitest(copy.directory, ['run', SPEC_FILE], {
        ...env,
        ['ATOMIZER_FIXTURE_HOLD']: '1',
        ['ATOMIZER_FIXTURE_SERVER']: 'stubborn'
      });
      await waitForLines('runs.log', 1);
      run.child.kill(signal);

      const { code } = await run.finished;
      const pids = await startedPids(copy.directory);

      expect(code).toBe(exitCode);
      expect(pids).toHaveLength(1);
      await expect(areStopped(pids)).resolves.toBe(true);
    });
  });

  describe('GIVEN a plain run of two projects that each have their own withAtomizer', (): void => {
    it.each(EXITS)(
      'WHEN %s arrives THEN the servers of both are stopped and the exit code is %i',
      async (signal, exitCode): Promise<void> => {
        run = startVitest(copy.directory, ['run', SPEC_FILE], {
          ...env,
          ['ATOMIZER_FIXTURE_FORM']: 'own-servers',
          ['ATOMIZER_FIXTURE_HOLD']: '1'
        });
        await waitForLines('runs.log', 2);
        run.child.kill(signal);

        const { code } = await run.finished;
        const pids = await startedPids(copy.directory);

        expect(code).toBe(exitCode);
        expect(pids).toHaveLength(2);
        await expect(areStopped(pids)).resolves.toBe(true);
      }
    );
  });

  describe('GIVEN a plain run whose server is still starting', (): void => {
    it('WHEN SIGINT arrives THEN the server is stopped and the exit code is 130', async (): Promise<void> => {
      run = startVitest(copy.directory, ['run', SPEC_FILE], { ...env, ['ATOMIZER_FIXTURE_SERVER']: 'slow' });
      await waitForLines('starts.log', 1);
      run.child.kill('SIGINT');

      const { code } = await run.finished;
      const pids = await startedPids(copy.directory);

      expect(code).toBe(130);
      await expect(linesOf('runs.log')).resolves.toStrictEqual([]);
      await expect(areStopped(pids)).resolves.toBe(true);
    });
  });

  describe('GIVEN vitest in watch mode after its first run', (): void => {
    it('WHEN a spec changes THEN it runs again on the same server, which stops with vitest', async (): Promise<void> => {
      run = startVitest(copy.directory, ['watch', SPEC_FILE], env);
      await waitForLines('runs.log', 1);
      await appendFile(join(copy.directory, SPEC_FILE), '// changed\n');
      await waitForLines('runs.log', 2);

      const pids = await startedPids(copy.directory);
      const wereAlive = pids.map(isAlive);

      run.child.kill('SIGTERM');
      await run.finished;

      expect(wereAlive).toStrictEqual([true]);
      await expect(areStopped(pids)).resolves.toBe(true);
    });
  });

  describe('GIVEN vitest in watch mode and a server that is up', (): void => {
    it('WHEN the config changes THEN the server is stopped and another one serves the next run', async (): Promise<void> => {
      run = startVitest(copy.directory, ['watch', SPEC_FILE], env);
      await waitForLines('runs.log', 1);
      await appendFile(join(copy.directory, 'vitest.config.ts'), '// changed\n');
      await waitForLines('runs.log', 2);

      const pids = await startedPids(copy.directory);
      const wereAlive = pids.map(isAlive);

      run.child.kill('SIGTERM');
      await run.finished;

      expect(wereAlive).toStrictEqual([false, true]);
      await expect(areStopped(pids)).resolves.toBe(true);
    });
  });

  describe('GIVEN vitest in watch mode and a server that needs longer to stop than teardownTimeout', (): void => {
    it('WHEN the user quits THEN vitest exits during the teardown and the server is killed', async (): Promise<void> => {
      const args = ['watch', '--teardownTimeout=200', '--reporter=default', '--reporter=./quit-reporter.ts'];

      run = startVitest(copy.directory, args, { ...env, ['ATOMIZER_FIXTURE_SERVER']: 'slow-stop' });

      const { output } = await run.finished;
      const pids = await startedPids(copy.directory);

      expect(output).toContain('close timed out after 200ms');
      expect(pids).toHaveLength(1);
      await expect(areStopped(pids)).resolves.toBe(true);
    });
  });
});
