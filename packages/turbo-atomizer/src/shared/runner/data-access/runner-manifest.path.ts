import { realpathSync } from 'node:fs';
import { findPackageJSON } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { RunnerMissingException } from '../common/runner-missing.exception.ts';
import type { Runner } from '../common/runner.type.ts';

/** `ENOENT`: an uninstall can leave an empty folder in `node_modules`, and `findPackageJSON` takes it for the package. */
const NOT_FOUND_CODES: unknown[] = ['ENOENT', 'ERR_MODULE_NOT_FOUND'];

const isNotFound = (error: unknown): boolean => error instanceof Error && 'code' in error && NOT_FOUND_CODES.includes(error.code);

const findManifest = (packageName: Runner['packageName'], packageDir: string): string | undefined => {
  const base = pathToFileURL(resolve(packageDir, 'package.json'));

  try {
    const manifestPath = findPackageJSON(packageName, base);

    if (manifestPath === undefined) return undefined;

    return realpathSync(manifestPath);
  } catch (error) {
    const notFound = isNotFound(error);

    if (notFound) throw new RunnerMissingException(packageName, packageDir, { cause: error });

    throw error;
  }
};

/**
 * The real path of the `package.json` of the test tool that `packageDir` resolves; throws when it has none.
 * `createRequire(packageDir)` also searches `NODE_PATH`. The bin shims of pnpm set it to their own store, so a package
 * without the test tool would get some other package's copy.
 */
export const resolveRunnerManifest = (packageName: Runner['packageName'], packageDir: string): string => {
  const manifestPath = findManifest(packageName, packageDir);

  if (manifestPath === undefined) throw new RunnerMissingException(packageName, packageDir);

  return manifestPath;
};
