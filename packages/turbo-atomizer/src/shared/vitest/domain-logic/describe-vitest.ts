import { resolve } from 'node:path';

import type { Vitest } from 'vitest/node';

import { ATOMIZER_METADATA_KEY, ATOMIZER_METADATA_VERSION } from '../../atomizer/common/atomizer.const.ts';
import type { AtomizerMetadata } from '../../atomizer/common/atomizer.type.ts';
import { toStringEnv } from '../../atomizer/utils/string-env.util.ts';
import type { SpecFile, SpecListing } from '../../playwright/common/spec-listing.type.ts';
import type { DescribeOptions } from '../../runner/common/runner.type.ts';
import type { VitestConfig } from '../common/vitest-list.type.ts';
import { vitestProvidedSchema } from '../common/vitest-provided.schema.ts';
import type { VitestServerFact } from '../common/vitest-provided.type.ts';
import { loadVitest } from '../data-access/vitest-module.path.ts';
import { toSpecFiles } from '../utils/vitest-spec-files.util.ts';

type ConfiguredReporter = VitestConfig['reporters'][number];

type ReporterFact = [string, unknown];

/** Stands in for the function itself, which has no text form; any value here means the snapshots can be shared. */
const OWN_SNAPSHOT_PATHS = 'resolveSnapshotPath';

const toReporterFact = (reporter: ConfiguredReporter): ReporterFact => {
  if (Array.isArray(reporter)) return [reporter[0], {}];

  return [reporter.constructor.name, {}];
};

const snapshotPathTemplateOf = (config: VitestConfig): string | null => {
  if (config.snapshotOptions.resolveSnapshotPath === undefined) return null;

  return OWN_SNAPSHOT_PATHS;
};

const webServersOf = (config: VitestConfig): VitestServerFact[] => {
  const raw: unknown = Reflect.get(config.provide, ATOMIZER_METADATA_KEY);

  if (raw === undefined) return [];

  return vitestProvidedSchema.parse(raw).webServers;
};

const toMetadata = (config: VitestConfig, captureServerEnv: boolean): AtomizerMetadata => {
  const metadata: AtomizerMetadata = {
    coverageEnabled: config.coverage.enabled,
    reporters: config.reporters.map(toReporterFact),
    setupProjects: [],
    snapshotDirs: [null],
    snapshotPathTemplates: [snapshotPathTemplateOf(config)],
    version: ATOMIZER_METADATA_VERSION,
    webServers: webServersOf(config)
  };

  if (!captureServerEnv) return metadata;

  const withServerEnv: AtomizerMetadata = { ...metadata, serverEnv: toStringEnv(process.env) };

  return withServerEnv;
};

const listFiles = async (vitest: Vitest, listSpecs: boolean): Promise<SpecFile[]> => {
  if (!listSpecs) return [];

  const specifications = await vitest.globTestSpecifications();

  return toSpecFiles(specifications);
};

/**
 * Resolves the vitest config in this process and reads its spec files and facts. It never calls `standalone()`, so no
 * `globalSetup` runs. Vitest and the config can leave handles open, so the caller has to exit the process itself.
 */
export const describeVitest = async (packageDir: string, configFile: string, options: DescribeOptions): Promise<SpecListing> => {
  const { node } = await loadVitest(packageDir);
  const vitest = await node.createVitest({ config: resolve(packageDir, configFile), run: true, watch: false });
  const metadata = toMetadata(vitest.config, options.captureServerEnv);
  const files = await listFiles(vitest, options.listSpecs);
  const listing: SpecListing = { files, metadata, rootDir: vitest.config.root };

  return listing;
};
