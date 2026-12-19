import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

import type * as vitestConfig from 'vitest/config';
import type * as vitestNode from 'vitest/node';

import { resolveRunnerManifest } from '../../runner/data-access/runner-manifest.path.ts';

type VitestModules = {
  readonly config: typeof vitestConfig;
  readonly node: typeof vitestNode;
};

/**
 * Loads the test package's own vitest, so this package needs no dependency on it.
 * One import after the other: `vitest/config` resolves to its CommonJS build, and loading both at once fails with
 * `ERR_REQUIRE_ESM_RACE_CONDITION`.
 */
export const loadVitest = async (packageDir: string): Promise<VitestModules> => {
  const manifestPath = resolveRunnerManifest('vitest', packageDir);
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
