import { basename, join, resolve } from 'node:path';

import { z } from 'zod';

import { ATOMIZER_CONFIG_FILE, ATOMIZER_PACKAGE_JSON_KEY } from '../../atomizer/common/atomizer.const.ts';
import { RUNNER_DEFAULTS } from '../../runner/common/runner-defaults.const.ts';
import type { RunnerName } from '../../runner/common/runner.type.ts';
import { atomizerConfigSchema } from '../common/atomizer-config.schema.ts';
import type {
  AtomizerConfig,
  AtomizerConfigSource,
  LoadedAtomizerConfig,
  ParsedAtomizerConfig
} from '../common/atomizer-config.type.ts';
import { ConfigConflictException } from '../common/config-conflict.exception.ts';
import { ConfigInvalidException } from '../common/config-invalid.exception.ts';
import { findRunnerConfig, readAtomizerConfigFile, readPackageJsonConfig } from '../data-access/atomizer-config.store.ts';

const configLocation = (packageDir: string, source: AtomizerConfigSource): string => {
  if (source === 'package-json') return `${join(packageDir, 'package.json')} "${ATOMIZER_PACKAGE_JSON_KEY}"`;

  return join(packageDir, ATOMIZER_CONFIG_FILE);
};

/** Describes a config field that belongs to another runner, or returns `undefined` when there is none. */
const wrongFieldDetails = (parsed: ParsedAtomizerConfig): string | undefined => {
  const ownField = RUNNER_DEFAULTS[parsed.runner].configField;

  for (const [owner, { configField }] of Object.entries(RUNNER_DEFAULTS)) {
    const isWrongField = configField !== ownField && parsed[configField] !== undefined;

    if (isWrongField) return `"${configField}" needs "runner": "${owner}"; this package uses "${parsed.runner}"`;
  }

  return undefined;
};

const resolveConfig = (packageDir: string, raw: unknown, source: AtomizerConfigSource): LoadedAtomizerConfig => {
  const result = atomizerConfigSchema.safeParse(raw);
  const location = configLocation(packageDir, source);

  if (!result.success) {
    const details = z.prettifyError(result.error);

    throw new ConfigInvalidException(location, details, { cause: result.error });
  }

  const wrongField = wrongFieldDetails(result.data);

  if (wrongField !== undefined) throw new ConfigInvalidException(location, wrongField);

  // At most one of the two is set: the check above rejects the other runner's field.
  const { playwrightConfig, vitestConfig, ...fields } = result.data;
  const ownConfigFile = playwrightConfig ?? vitestConfig;
  const defaults = RUNNER_DEFAULTS[fields.runner];
  const packageName = basename(resolve(packageDir));
  const generatedPackage = fields.generatedPackage ?? `tools/${packageName}-atoms`;
  const configFile = ownConfigFile ?? findRunnerConfig(packageDir, defaults) ?? defaults.configFiles[0];
  const snapshotGlobs = fields.snapshotGlobs ?? defaults.snapshotGlobs;
  const config: AtomizerConfig = { ...fields, configFile, generatedPackage, snapshotGlobs };
  const hasConfigFileField = ownConfigFile !== undefined;
  const hasGeneratedPackage = fields.generatedPackage !== undefined;
  const loaded: LoadedAtomizerConfig = { config, hasConfigFileField, hasGeneratedPackage, source };

  return loaded;
};

/** The config of a package that has none, with the defaults of the given runner. */
export const defaultAtomizerConfig = (packageDir: string, runner: RunnerName): LoadedAtomizerConfig => {
  return resolveConfig(packageDir, { runner }, 'default');
};

/**
 * Loads a test package's config from `turbo-atomizer.json` or the `package.json` key and fills in the defaults. Without either
 * it returns the defaults with source `default`. Throws when both exist or the config is invalid.
 */
export const loadAtomizerConfig = async (packageDir: string): Promise<LoadedAtomizerConfig> => {
  const fileConfig = await readAtomizerConfigFile(packageDir);
  const packageConfig = await readPackageJsonConfig(packageDir);
  const hasFile = fileConfig !== undefined;
  const hasKey = packageConfig !== undefined;

  if (hasFile && hasKey) throw new ConfigConflictException(packageDir);

  if (hasFile) return resolveConfig(packageDir, fileConfig, 'file');

  if (hasKey) return resolveConfig(packageDir, packageConfig, 'package-json');

  return resolveConfig(packageDir, {}, 'default');
};
