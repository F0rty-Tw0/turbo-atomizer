import { posix } from 'node:path';

import type { DoctorFinding } from '../../../doctor/common/doctor-finding.type.ts';
import { toListLine } from '../../../sync/utils/list-line.util.ts';
import type { SpecListing } from '../../playwright/common/spec-listing.type.ts';
import { VITEST_RUNNER_FLAG } from '../../vitest/common/vitest-options.const.ts';
import { listVitestSpecs } from '../../vitest/data-access/vitest-list.process.ts';
import { mergeVitestReports } from '../../vitest/data-access/vitest-merge.process.ts';
import { runVitestFile } from '../../vitest/data-access/vitest-run.process.ts';
import { getVitestVersion } from '../../vitest/data-access/vitest-version.path.ts';
import { parseVitestExecArgs } from '../../vitest/utils/vitest-exec-args.util.ts';
import type { PeerVersionFinding } from '../../workspace/common/workspace.type.ts';
import { RUNNER_DEFAULTS } from '../common/runner-defaults.const.ts';
import type { DescribeOptions, FileRun, MergeInput, Runner, RunnerEntries } from '../common/runner.type.ts';

/** Blob report exec writes under `.atomizer/<slug>/`. */
const BLOB_FILE = 'blob.json';

const { configField, configFiles, snapshotGlobs } = RUNNER_DEFAULTS.vitest;

const carrierSnapshotInput = (taskPath: string): string => {
  const directory = posix.dirname(taskPath);
  const fileName = posix.basename(taskPath);

  return posix.join(directory, '__snapshots__', `${fileName}.snap`);
};

const toPackagePath = (absPath: string, _rootDir: string, packageDir: string): string => toListLine(absPath, packageDir);

/**
 * Wires the vitest parts into one `Runner`. Nothing imported here may import `runner-registry.ts` or a module that calls it,
 * such as `sync.ts` or `exec.ts`: that would close an import cycle.
 */
export const createVitestRunner = (entries: RunnerEntries): Runner => {
  const describeConfig = async (packageDir: string, configFile: string, options: DescribeOptions): Promise<SpecListing> => {
    return listVitestSpecs(entries.vitestList, packageDir, configFile, options);
  };

  const mergeReports = async (input: MergeInput): Promise<number> => mergeVitestReports(entries.vitestMerge, input);

  const runFile = async (run: FileRun): Promise<number> => runVitestFile(entries.vitestRun, run);

  const runner: Runner = {
    describe: describeConfig,
    mergeReports,
    runFile,
    version: getVitestVersion,
    blobFile: BLOB_FILE,
    carrierSnapshotInput,
    checkMetadata: (): DoctorFinding[] => [],
    checkVersion: (): PeerVersionFinding[] => [],
    closingFlags: [VITEST_RUNNER_FLAG],
    commandFlags: (): string[] => [],
    configField,
    configFiles,
    name: 'vitest',
    nextSteps: (): string[] => [],
    packageName: 'vitest',
    parseExecArgs: parseVitestExecArgs,
    snapshotGlobs,
    toListLine: toPackagePath,
    validateListLine: (): undefined => undefined
  };

  return runner;
};
