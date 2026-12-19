import { dirname, join, resolve } from 'node:path';

import { failMerge } from './merge-failure.ts';
import { runPlaywrightMerge } from '../../shared/playwright/data-access/playwright-merge.process.ts';
import type { MergeInput } from '../../shared/runner/common/runner.type.ts';
import { MERGE_STATUS_FILE, PASSED_STATUS } from '../common/reports.const.ts';
import { removeMergeConfig, writeMergeConfig } from '../data-access/merge-config.store.ts';
import { readMergeStatus } from '../data-access/merge-status.store.ts';
import { renderMergeConfig } from '../utils/merge-config.util.ts';

/** No status means the reporter never ran, so the merged result is unknown: fail rather than report a pass. */
const statusExitCode = (packageDir: string, status: string | undefined): number => {
  if (status === undefined) return failMerge(packageDir, 'the merge left no merge status, so its result is unknown');

  if (status === PASSED_STATUS) return 0;

  return 1;
};

/** Playwright 1.64 `merge-reports` exits 0 when tests failed, so a zero exit defers to the status reporter's file. */
const mergedExitCode = async (input: MergeInput, configPath: string, statusFile: string): Promise<number> => {
  const exitCode = await runPlaywrightMerge(input.packageDir, input.blobDir, configPath);

  if (exitCode !== 0) return exitCode;

  const status = await readMergeStatus(statusFile);

  return statusExitCode(input.packageDir, status);
};

/**
 * Merges the blobs in `input.blobDir` with Playwright and returns the exit code. `statusReporter` is the merge-status
 * reporter module the temporary merge config loads.
 */
export const mergePlaywrightReports = async (statusReporter: string, input: MergeInput): Promise<number> => {
  const configDir = dirname(resolve(input.packageDir, input.configFile));
  const statusFile = join(input.blobDir, MERGE_STATUS_FILE);
  const statusOptions = { statusFile };
  const statusEntry: [string, unknown] = [statusReporter, statusOptions];
  const text = renderMergeConfig(input.metadata.reporters, input.rootDir, statusEntry);
  const configPath = await writeMergeConfig(configDir, text);

  try {
    return await mergedExitCode(input, configPath, statusFile);
  } finally {
    await removeMergeConfig(configPath);
  }
};
