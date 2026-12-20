import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { FileRun, RunnerExecArgs } from '../../shared/runner/common/runner.type.ts';
import type { SlugPaths } from '../common/exec.type.ts';
import { runPlaywrightTest } from '../data-access/playwright-test.process.ts';
import { EXEC_ARGS_STUB, SLUG_PATHS_STUB } from '../test/stubs/exec.stub.ts';
import { runPlaywrightFile } from './playwright-file-run.ts';

vi.mock('../data-access/playwright-test.process.ts');

const COUNT_REPORTER_PATH = '/pkg/count-reporter.cjs';

describe('FEATURE: playwright file run', (): void => {
  let dir: string;
  let run: FileRun;
  let stderrChunks: string[];

  const captureStderr = (chunk: string | Uint8Array): boolean => {
    stderrChunks.push(String(chunk));

    return true;
  };

  beforeEach(async (): Promise<void> => {
    dir = await mkdtemp(join(tmpdir(), 'atomizer-file-run-'));

    const paths: SlugPaths = { ...SLUG_PATHS_STUB, count: join(dir, 'count.json'), testList: join(dir, 'test-list.txt') };

    run = { args: EXEC_ARGS_STUB, configFile: 'playwright.config.ts', leaseEnv: {}, packageDir: dir, paths };
    stderrChunks = [];
    vi.spyOn(process.stderr, 'write').mockImplementation(captureStderr);
  });

  afterEach(async (): Promise<void> => {
    vi.restoreAllMocks();
    await rm(dir, { force: true, recursive: true });
  });

  describe('GIVEN a Playwright run that exits 0', (): void => {
    beforeEach((): void => {
      vi.mocked(runPlaywrightTest).mockResolvedValue({ code: 0, signal: null });
    });

    it('WHEN it counted tests THEN the file run exits 0 and its test list holds the list line', async (): Promise<void> => {
      await writeFile(run.paths.count, '{"selected":2}');

      const exitCode = await runPlaywrightFile(COUNT_REPORTER_PATH, run);
      const testList = await readFile(run.paths.testList, 'utf8');

      expect(exitCode).toBe(0);
      expect(testList).toBe('a.spec.ts\n');
    });

    it('WHEN the server lease has env THEN Playwright runs with it in the package dir', async (): Promise<void> => {
      const leaseEnv = { leasedPort: '4200' };
      const leasedRun: FileRun = { ...run, leaseEnv };
      const env: unknown = expect.objectContaining(leaseEnv);

      await runPlaywrightFile(COUNT_REPORTER_PATH, leasedRun);

      expect(runPlaywrightTest).toHaveBeenCalledWith(expect.objectContaining({ cwd: dir, env }));
    });

    it('WHEN it selected no tests THEN the file run exits 1 and asks for a sync', async (): Promise<void> => {
      await writeFile(run.paths.count, '{"selected":0}');

      const exitCode = await runPlaywrightFile(COUNT_REPORTER_PATH, run);

      expect(exitCode).toBe(1);
      expect(stderrChunks).toStrictEqual(['turbo-atomizer exec: no tests selected for tests/a.spec.ts; run turbo-atomizer sync\n']);
    });

    it('WHEN a filter selected no tests THEN the file run exits 0', async (): Promise<void> => {
      const args: RunnerExecArgs = { ...EXEC_ARGS_STUB, hasFilter: true };
      const filteredRun: FileRun = { ...run, args };

      await writeFile(run.paths.count, '{"selected":0}');

      const exitCode = await runPlaywrightFile(COUNT_REPORTER_PATH, filteredRun);

      expect(exitCode).toBe(0);
    });

    it('WHEN it left no count file THEN the file run exits 1 and names the file', async (): Promise<void> => {
      const exitCode = await runPlaywrightFile(COUNT_REPORTER_PATH, run);

      expect(exitCode).toBe(1);
      expect(stderrChunks).toStrictEqual([`turbo-atomizer exec: the counting reporter wrote no count file at ${run.paths.count}\n`]);
    });
  });

  describe('GIVEN a Playwright run that fails', (): void => {
    it('WHEN it exits 3 THEN that code is returned and the missing count file is not reported', async (): Promise<void> => {
      vi.mocked(runPlaywrightTest).mockResolvedValue({ code: 3, signal: null });

      const exitCode = await runPlaywrightFile(COUNT_REPORTER_PATH, run);

      expect(exitCode).toBe(3);
      expect(stderrChunks).toStrictEqual([]);
    });

    it('WHEN SIGTERM ended it THEN the file run exits 143', async (): Promise<void> => {
      vi.mocked(runPlaywrightTest).mockResolvedValue({ code: null, signal: 'SIGTERM' });

      const exitCode = await runPlaywrightFile(COUNT_REPORTER_PATH, run);

      expect(exitCode).toBe(143);
    });
  });
});
