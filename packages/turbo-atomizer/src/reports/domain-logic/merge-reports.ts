import { resolve } from 'node:path';

import { failMerge } from './merge-failure.ts';
import { mergePlaywrightReports } from './playwright-merge.ts';
import { toFileTaskPaths } from '../../shared/atomizer/utils/file-tasks.util.ts';
import type { AtomizerConfig } from '../../shared/config/common/atomizer-config.type.ts';
import { loadAtomizerConfig } from '../../shared/config/domain-logic/atomizer-config.ts';
import { listSpecs } from '../../shared/playwright/data-access/playwright-list.process.ts';
import type { MergeInput } from '../../shared/runner/common/runner.type.ts';
import { readTurboJson } from '../../shared/turbo/data-access/turbo-json.store.ts';
import { findWorkspaceRoot } from '../../shared/turbo/data-access/workspace-root.store.ts';
import { toAtomSlug } from '../../sync/utils/atom-slug.util.ts';
import { collectBlobs, createBlobDir, removeBlobDir } from '../data-access/blob-collect.store.ts';
import { blobCountWarning, missingBlobMessage } from '../utils/blob-count.util.ts';

const readFileTaskSlugs = async (packageDir: string, config: AtomizerConfig): Promise<string[] | undefined> => {
  const root = await findWorkspaceRoot(packageDir);
  const generated = await readTurboJson(resolve(root, config.generatedPackage));

  if (generated === undefined) return undefined;

  const tasks = generated.content.tasks ?? {};

  return toFileTaskPaths(tasks, config.task).map(toAtomSlug);
};

/** A file task that ran without leaving a blob crashed before Playwright reported, so the merge fails even when the rest pass. */
const missingExitCode = (packageDir: string, missing: string[]): number => {
  if (missing.length === 0) return 0;

  return failMerge(packageDir, missingBlobMessage(missing));
};

const mergeBlobs = async (input: MergeInput, slugs: string[], statusReporterPath: string): Promise<number> => {
  const blobs = await collectBlobs(input.packageDir, slugs, input.blobDir);
  const warning = blobCountWarning(blobs, slugs.length);

  if (warning !== undefined) process.stderr.write(`${warning} Package: ${input.packageDir}\n`);

  const missingCode = missingExitCode(input.packageDir, blobs.missing);

  if (blobs.copied === 0) return missingCode;

  const mergeCode = await mergePlaywrightReports(statusReporterPath, input);

  return Math.max(mergeCode, missingCode);
};

/**
 * Spec §6.5: merges the blob reports of the current file tasks of one test package; returns the merge exit code.
 * `statusReporterPath` is the merge-status reporter module the merge config loads.
 */
export const mergeReports = async (packageDir: string, statusReporterPath: string): Promise<number> => {
  const { config } = await loadAtomizerConfig(packageDir);
  const listing = await listSpecs(packageDir, config.configFile, { metadataOnly: true });
  const metadata = listing.metadata;

  if (metadata === undefined) return failMerge(packageDir, `${config.configFile} is not wrapped in withAtomizer()`);

  const slugs = await readFileTaskSlugs(packageDir, config);

  if (slugs === undefined)
    return failMerge(packageDir, `no generated turbo.json in ${config.generatedPackage}; run turbo-atomizer sync`);

  const blobDir = await createBlobDir();
  const input: MergeInput = { blobDir, configFile: config.configFile, metadata, packageDir, rootDir: listing.rootDir };

  try {
    return await mergeBlobs(input, slugs, statusReporterPath);
  } finally {
    await removeBlobDir(blobDir);
  }
};
