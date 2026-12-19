import type { ConfigEnv, ViteUserConfig, ViteUserConfigExport } from 'vitest/config';

import { ATOMIZER_METADATA_KEY } from '../../atomizer/common/atomizer.const.ts';
import type { VitestProvided, VitestServerFact } from '../common/vitest-provided.type.ts';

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
    return async (env: ConfigEnv): Promise<ViteUserConfig> => {
      const resolved = await config(env);

      return withServers(resolved, webServers, setupPath);
    };
  }

  if (config instanceof Promise) return config.then((resolved): ViteUserConfig => withServers(resolved, webServers, setupPath));

  return withServers(config, webServers, setupPath);
};
