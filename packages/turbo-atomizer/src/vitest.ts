/* eslint-disable local/no-unused-exports -- the package's public `./vitest` export */
import type { ViteUserConfigExport } from 'vitest/config';

import type { AtomizerOptions, WebServerOptions } from './shared/atomizer/common/web-server.type.ts';
import { toWebServerFact } from './shared/atomizer/utils/web-server-fact.util.ts';
import type { VitestServerFact } from './shared/vitest/common/vitest-provided.type.ts';
import { applyVitestAtomizer } from './shared/vitest/utils/apply-vitest-atomizer.util.ts';
import { globalSetupPath } from './shared/vitest/utils/global-setup-path.util.ts';

export type { AtomizerOptions, WebServerOptions } from './shared/atomizer/common/web-server.type.ts';

const toVitestServerFact = (server: WebServerOptions): VitestServerFact => {
  const common = toWebServerFact(server);
  const fact: VitestServerFact = { ...common, reuseExistingServer: server.reuseExistingServer };

  return fact;
};

const toVitestServerFacts = (webServer: AtomizerOptions['webServer']): VitestServerFact[] => {
  if (webServer === undefined) return [];

  if (Array.isArray(webServer)) return webServer.map(toVitestServerFact);

  const fact = toVitestServerFact(webServer);

  return [fact];
};

/**
 * Gives a vitest config the web servers its tests need. Only a package with a web server needs it; everything else of
 * turbo-atomizer works on a plain vitest config.
 *
 * In a plain run (`vitest`, `vitest run`, an editor) it starts the servers before the first test and stops them when vitest
 * ends. Files that run as their own turbo task share one server instead.
 *
 * @param config - The root config: an object, a promise of one, or a function. Wrap the whole config, not a single inline project.
 * @param options - The web servers, with the fields of Playwright's `webServer`.
 * @returns A config of the same type, for `export default`.
 *
 * @example
 * ```ts
 * import { withAtomizer } from 'turbo-atomizer/vitest';
 * import { defineConfig } from 'vitest/config';
 *
 * export default withAtomizer(defineConfig({ test: {} }), {
 *   webServer: { command: 'node server.js', url: 'http://127.0.0.1:3000' }
 * });
 * ```
 */
export function withAtomizer<TConfig extends ViteUserConfigExport>(config: TConfig, options: AtomizerOptions): TConfig;

export function withAtomizer(config: ViteUserConfigExport, options: AtomizerOptions): ViteUserConfigExport {
  const webServers = toVitestServerFacts(options.webServer);
  const setupPath = globalSetupPath(import.meta.filename);

  return applyVitestAtomizer(config, webServers, setupPath);
}
