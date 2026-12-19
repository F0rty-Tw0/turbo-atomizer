import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mergePlaywrightReports } from './playwright-merge.ts';
import { runPlaywrightMerge } from '../../shared/playwright/data-access/playwright-merge.process.ts';
import type { MergeInput } from '../../shared/runner/common/runner.type.ts';
import { ATOMIZER_METADATA_STUB } from '../../sync/test/stubs/atomizer-metadata.stub.ts';

vi.mock('../../shared/playwright/data-access/playwright-merge.process.ts');

const STATUS_REPORTER_PATH = '/pkg/merge-status-reporter.cjs';

describe('FEATURE: playwright merge', (): void => {
  let blobDir: string;
  let packageDir: string;
  let input: MergeInput;
  let mergeConfigText: string;

  const mergeWithStatus = (status: string) => {
    return async (_packageDir: string, _blobDir: string, configPath: string): Promise<number> => {
      mergeConfigText = await readFile(configPath, 'utf8');
      await writeFile(join(blobDir, 'merge-status.json'), JSON.stringify({ status }));

      return 0;
    };
  };

  beforeEach(async (): Promise<void> => {
    blobDir = await mkdtemp(join(tmpdir(), 'atomizer-merge-blobs-'));
    packageDir = await mkdtemp(join(tmpdir(), 'atomizer-merge-package-'));
    input = { blobDir, configFile: 'playwright.config.ts', metadata: ATOMIZER_METADATA_STUB, packageDir, rootDir: packageDir };
    mergeConfigText = '';
    vi.spyOn(process.stderr, 'write').mockReturnValue(true);
  });

  afterEach(async (): Promise<void> => {
    vi.restoreAllMocks();
    await rm(blobDir, { force: true, recursive: true });
    await rm(packageDir, { force: true, recursive: true });
  });

  describe('GIVEN a merge that exits 0', (): void => {
    it('WHEN the status is passed THEN it exits 0 and its config loaded the status reporter', async (): Promise<void> => {
      vi.mocked(runPlaywrightMerge).mockImplementation(mergeWithStatus('passed'));

      const exitCode = await mergePlaywrightReports(STATUS_REPORTER_PATH, input);

      expect(exitCode).toBe(0);
      expect(mergeConfigText).toContain(STATUS_REPORTER_PATH);
    });

    it('WHEN the status is failed THEN it exits 1', async (): Promise<void> => {
      vi.mocked(runPlaywrightMerge).mockImplementation(mergeWithStatus('failed'));

      const exitCode = await mergePlaywrightReports(STATUS_REPORTER_PATH, input);

      expect(exitCode).toBe(1);
    });

    it('WHEN it left no status THEN it exits 1 and says so', async (): Promise<void> => {
      vi.mocked(runPlaywrightMerge).mockResolvedValue(0);

      const exitCode = await mergePlaywrightReports(STATUS_REPORTER_PATH, input);

      expect(exitCode).toBe(1);
      expect(process.stderr.write).toHaveBeenCalledWith(expect.stringContaining('the merge left no merge status'));
    });
  });

  describe('GIVEN a merge that does not finish', (): void => {
    it('WHEN it exits 2 THEN that code is returned', async (): Promise<void> => {
      vi.mocked(runPlaywrightMerge).mockResolvedValue(2);

      const exitCode = await mergePlaywrightReports(STATUS_REPORTER_PATH, input);

      expect(exitCode).toBe(2);
    });

    it('WHEN it throws THEN the error is passed on and the merge config is removed', async (): Promise<void> => {
      const failure = new Error('merge crashed');

      vi.mocked(runPlaywrightMerge).mockRejectedValue(failure);

      await expect(mergePlaywrightReports(STATUS_REPORTER_PATH, input)).rejects.toBe(failure);
      await expect(readdir(packageDir)).resolves.toStrictEqual([]);
    });
  });
});
