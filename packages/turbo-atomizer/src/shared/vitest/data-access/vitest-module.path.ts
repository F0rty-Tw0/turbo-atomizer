import { createRequire, findPackageJSON } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import type * as vitestConfig from 'vitest/config';
import type * as vitestNode from 'vitest/node';

type VitestModules = {
  readonly config: typeof vitestConfig;
  readonly node: typeof vitestNode;
};

const findVitestManifest = (packageDir: string): string | undefined => {
  const base = pathToFileURL(resolve(packageDir, 'package.json'));

  return findPackageJSON('vitest', base);
};

/**
 * The `package.json` of the vitest that `packageDir` resolves; throws when it has none.
 * `createRequire(packageDir)` alone also searches `NODE_PATH`. The bin shims of pnpm set it to their own store, so a package
 * without vitest would get some other package's copy.
 */
export const resolveVitestManifest = (packageDir: string): string => {
  const message = `vitest is not installed in ${packageDir}`;
  let manifestPath: string | undefined;

  try {
    manifestPath = findVitestManifest(packageDir);
  } catch (error) {
    throw new Error(message, { cause: error });
  }

  if (manifestPath === undefined) throw new Error(message);

  return manifestPath;
};

/**
 * Loads the test package's own vitest, so this package needs no dependency on it.
 * One import after the other: `vitest/config` resolves to its CommonJS build, and loading both at once fails with
 * `ERR_REQUIRE_ESM_RACE_CONDITION`.
 */
export const loadVitest = async (packageDir: string): Promise<VitestModules> => {
  const manifestPath = resolveVitestManifest(packageDir);
  const require = createRequire(manifestPath);
  const nodeUrl = pathToFileURL(require.resolve('vitest/node'));
  const configUrl = pathToFileURL(require.resolve('vitest/config'));
  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- import() of a URL known only at run time is untyped
  const node: typeof vitestNode = await import(nodeUrl.href);
  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- import() of a URL known only at run time is untyped
  const config: typeof vitestConfig = await import(configUrl.href);
  const modules: VitestModules = { config, node };

  return modules;
};
