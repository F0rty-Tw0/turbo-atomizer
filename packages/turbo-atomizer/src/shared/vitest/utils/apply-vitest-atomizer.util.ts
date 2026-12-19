import type { ConfigEnv, ViteUserConfig, ViteUserConfigExport } from 'vitest/config';

import { ATOMIZER_METADATA_KEY } from '../../atomizer/common/atomizer.const.ts';
import type { VitestProvided, VitestServerFact } from '../common/vitest-provided.type.ts';

type ResolvedForm = Promise<ViteUserConfig> | ViteUserConfig;

const withServers = (config: ViteUserConfig, webServers: VitestServerFact[], setupPath: string): ViteUserConfig => {
  const { globalSetup: ownSetup = [], provide: ownProvide } = config.test ?? {};
  const provided: VitestProvided = { webServers };
  const provide = { ...ownProvide, [ATOMIZER_METADATA_KEY]: provided };
  const setups = [setupPath, ownSetup];
  const globalSetup = setups.flat();
  const test: ViteUserConfig['test'] = { ...config.test, globalSetup, provide };
  const wrapped: ViteUserConfig = { ...config, test };

  return wrapped;
};

/** Adds a promise only when there is one: a caller can pass the result of a synchronous config function to `mergeConfig`. */
const wrapResolved = (config: ResolvedForm, webServers: VitestServerFact[], setupPath: string): ResolvedForm => {
  if (config instanceof Promise) return config.then((resolved): ViteUserConfig => withServers(resolved, webServers, setupPath));

  return withServers(config, webServers, setupPath);
};

/**
 * `withAtomizer` for vitest without the path of its own module. Puts the global setup that starts the servers in front of the
 * user's, and publishes the servers for it and for `sync`. Without servers it returns `config` itself.
 */
export const applyVitestAtomizer = (
  config: ViteUserConfigExport,
  webServers: VitestServerFact[],
  setupPath: string
): ViteUserConfigExport => {
  if (webServers.length === 0) return config;

  if (typeof config === 'function') {
    return (env: ConfigEnv): ResolvedForm => {
      const resolved = config(env);

      return wrapResolved(resolved, webServers, setupPath);
    };
  }

  return wrapResolved(config, webServers, setupPath);
};
