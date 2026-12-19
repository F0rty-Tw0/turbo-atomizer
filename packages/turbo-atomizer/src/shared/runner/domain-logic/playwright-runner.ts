import { checkPlaywrightMetadata } from '../../../doctor/utils/doctor-metadata.util.ts';
import { runPlaywrightFile } from '../../../exec/domain-logic/playwright-file-run.ts';
import { parsePlaywrightExecArgs } from '../../../exec/utils/playwright-exec-args.util.ts';
import { initNextSteps } from '../../../init/utils/init-summary.util.ts';
import { mergePlaywrightReports } from '../../../reports/domain-logic/playwright-merge.ts';
import { toListLine } from '../../../sync/utils/list-line.util.ts';
import { validateListLine } from '../../../sync/utils/spec-validation.util.ts';
import { needsBlobReporter } from '../../../sync/utils/sync-metadata.util.ts';
import {
  ATOMIZER_BLOB_FLAG,
  DEFAULT_SNAPSHOT_GLOBS,
  PLAYWRIGHT_CONFIG_FILES,
  TURBO_ATOMIZER_SERVER_ENV_ENV
} from '../../atomizer/common/atomizer.const.ts';
import type { AtomizerMetadata } from '../../atomizer/common/atomizer.type.ts';
import type { SpecListing } from '../../playwright/common/spec-listing.type.ts';
import { listSpecs } from '../../playwright/data-access/playwright-list.process.ts';
import { getPlaywrightVersion } from '../../playwright/data-access/playwright-version.path.ts';
import { checkPlaywrightVersion } from '../../workspace/utils/peer-versions.util.ts';
import type { DescribeOptions, FileRun, MergeInput, Runner, RunnerEntries, RunnerExecArgs } from '../common/runner.type.ts';

/** Blob report exec writes under `.atomizer/<slug>/`. */
const BLOB_FILE = 'blob.zip';

const SERVER_ENV = { [TURBO_ATOMIZER_SERVER_ENV_ENV]: '1' };

const describeConfig = async (packageDir: string, configFile: string, options: DescribeOptions): Promise<SpecListing> => {
  const metadataOnly = !options.listSpecs;

  if (options.captureServerEnv) return listSpecs(packageDir, configFile, { extraEnv: SERVER_ENV, metadataOnly });

  return listSpecs(packageDir, configFile, { metadataOnly });
};

const carrierSnapshotInput = (taskPath: string): string => `${taskPath}-snapshots/**`;

const commandFlags = (metadata: AtomizerMetadata): string[] => {
  const needsBlob = needsBlobReporter(metadata);

  if (!needsBlob) return [];

  return [ATOMIZER_BLOB_FLAG];
};

/**
 * Wires the Playwright parts of each feature into one `Runner`. Nothing imported here may import `runner-registry.ts` or a
 * module that calls it, such as `sync.ts` or `exec.ts`: that would close an import cycle.
 */
export const createPlaywrightRunner = (entries: RunnerEntries): Runner => {
  const mergeReports = async (input: MergeInput): Promise<number> => mergePlaywrightReports(entries.statusReporter, input);
  const runFile = async (run: FileRun): Promise<number> => runPlaywrightFile(entries.countReporter, run);

  const parseExecArgs = (argv: string[], envArgs: string[]): RunnerExecArgs => {
    return parsePlaywrightExecArgs(entries.countReporter, argv, envArgs);
  };

  const runner: Runner = {
    describe: describeConfig,
    mergeReports,
    runFile,
    version: getPlaywrightVersion,
    blobFile: BLOB_FILE,
    carrierSnapshotInput,
    checkMetadata: checkPlaywrightMetadata,
    checkVersion: checkPlaywrightVersion,
    closingFlags: [],
    commandFlags,
    configField: 'playwrightConfig',
    configFiles: PLAYWRIGHT_CONFIG_FILES,
    name: 'playwright',
    nextSteps: initNextSteps,
    packageName: '@playwright/test',
    parseExecArgs,
    snapshotGlobs: DEFAULT_SNAPSHOT_GLOBS,
    toListLine,
    validateListLine
  };

  return runner;
};
