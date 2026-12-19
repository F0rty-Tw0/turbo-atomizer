import { basename, join, resolve } from 'node:path';

import { z } from 'zod';

import {
  ATOMIZER_CONFIG_FILE,
  ATOMIZER_PACKAGE_JSON_KEY,
  DEFAULT_PLAYWRIGHT_CONFIG,
  PLAYWRIGHT_CONFIG_FILES
} from '../../atomizer/common/atomizer.const.ts';
import { atomizerConfigSchema } from '../common/atomizer-config.schema.ts';
import type { AtomizerConfig, AtomizerConfigSource, LoadedAtomizerConfig } from '../common/atomizer-config.type.ts';
import { ConfigConflictException } from '../common/config-conflict.exception.ts';
import { ConfigInvalidException } from '../common/config-invalid.exception.ts';
import { findRunnerConfig, readAtomizerConfigFile, readPackageJsonConfig } from '../data-access/atomizer-config.store.ts';

const configLocation = (packageDir: string, source: AtomizerConfigSource): string => {
  if (source === 'package-json') return `${join(packageDir, 'package.json')} "${ATOMIZER_PACKAGE_JSON_KEY}"`;

  return join(packageDir, ATOMIZER_CONFIG_FILE);
};

const resolveConfig = (packageDir: string, raw: unknown, source: AtomizerConfigSource): LoadedAtomizerConfig => {
  const result = atomizerConfigSchema.safeParse(raw);

  if (!result.success) {
    const location = configLocation(packageDir, source);
    const details = z.prettifyError(result.error);

    throw new ConfigInvalidException(location, details, { cause: result.error });
  }

  const packageName = basename(resolve(packageDir));
  const { playwrightConfig, ...fields } = result.data;
  const generatedPackage = fields.generatedPackage ?? `tools/${packageName}-atoms`;
  const configFile =
    playwrightConfig ?? findRunnerConfig(packageDir, { configFiles: PLAYWRIGHT_CONFIG_FILES }) ?? DEFAULT_PLAYWRIGHT_CONFIG;
  const config: AtomizerConfig = { ...fields, configFile, generatedPackage, runner: 'playwright' };
  const hasGeneratedPackage = fields.generatedPackage !== undefined;
  const loaded: LoadedAtomizerConfig = { config, hasGeneratedPackage, source };

  return loaded;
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
