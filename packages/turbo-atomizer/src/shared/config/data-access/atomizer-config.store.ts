import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { z } from 'zod';

import { ATOMIZER_CONFIG_FILE, ATOMIZER_PACKAGE_JSON_KEY } from '../../atomizer/common/atomizer.const.ts';
import type { Runner } from '../../runner/common/runner.type.ts';
import type { ParsedAtomizerConfig } from '../common/atomizer-config.type.ts';
import { ConfigInvalidException } from '../common/config-invalid.exception.ts';

const packageConfigField = z.unknown().optional();

const packageJsonSchema = z.looseObject({
  [ATOMIZER_PACKAGE_JSON_KEY]: packageConfigField
});

const readJson = async (filePath: string): Promise<unknown> => {
  const text = await readFile(filePath, 'utf8');

  try {
    const raw: unknown = JSON.parse(text);

    return raw;
  } catch (error) {
    const details = String(error);

    throw new ConfigInvalidException(filePath, details, { cause: error });
  }
};

/** Returns the parsed `turbo-atomizer.json`, or `undefined` when the file is absent. */
export const readAtomizerConfigFile = async (packageDir: string): Promise<unknown> => {
  const filePath = join(packageDir, ATOMIZER_CONFIG_FILE);
  const exists = existsSync(filePath);

  if (!exists) return undefined;

  return readJson(filePath);
};

/** Returns the `"turbo-atomizer"` key of `package.json`, or `undefined` when the key or the file is absent. */
export const readPackageJsonConfig = async (packageDir: string): Promise<unknown> => {
  const filePath = join(packageDir, 'package.json');
  const exists = existsSync(filePath);

  if (!exists) return undefined;

  const raw = await readJson(filePath);
  const manifest = packageJsonSchema.safeParse(raw);

  if (!manifest.success) {
    const details = z.prettifyError(manifest.error);

    throw new ConfigInvalidException(filePath, details, { cause: manifest.error });
  }

  return manifest.data[ATOMIZER_PACKAGE_JSON_KEY];
};

/** The first of the runner's config files that exists in the package. */
export const findRunnerConfig = (packageDir: string, runner: Pick<Runner, 'configFiles'>): string | undefined => {
  return runner.configFiles.find((name) => existsSync(join(packageDir, name)));
};

export const writeAtomizerConfigFile = async (packageDir: string, partial: Partial<ParsedAtomizerConfig>): Promise<boolean> => {
  const fileConfig = await readAtomizerConfigFile(packageDir);
  const packageConfig = await readPackageJsonConfig(packageDir);
  const hasConfig = fileConfig !== undefined || packageConfig !== undefined;

  if (hasConfig) return false;

  const text = `${JSON.stringify(partial, null, 2)}\n`;

  await writeFile(join(packageDir, ATOMIZER_CONFIG_FILE), text, { flag: 'wx' });

  return true;
};
