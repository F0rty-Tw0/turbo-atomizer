import type { PlaywrightTestConfig } from '@playwright/test';

import { getAtomizerEnv } from './config/atomizer-env.schema.ts';
import { toStringEnv } from './shared/atomizer/utils/string-env.util.ts';
import { applyAtomizer } from './shared/playwright/utils/apply-atomizer.util.ts';

/**
 * Wraps a Playwright config so turbo-atomizer can run each spec file as its own turbo task. Required: `sync`, `doctor` and
 * `merge-reports` read the reporters, web servers and setup projects through it.
 *
 * Outside turbo-atomizer (`playwright test`, the UI, an editor) it returns `config` itself. In a file task it returns a copy
 * with `reuseExistingServer: true` on every web server, so the files share one server.
 *
 * @param config - The final config, from `defineConfig` or a plain object. Wrap the outermost value.
 * @returns A config of the same type, for `export default`.
 * @throws When a `TURBO_ATOMIZER*` environment variable is invalid.
 *
 * @example
 * ```ts
 * import { defineConfig } from '@playwright/test';
 * import { withAtomizer } from 'turbo-atomizer/playwright';
 *
 * export default withAtomizer(
 *   defineConfig({
 *     testDir: './tests',
 *     webServer: { command: 'node server.js', url: 'http://127.0.0.1:3000' }
 *   })
 * );
 * ```
 */
export const withAtomizer = <TConfig extends PlaywrightTestConfig>(config: TConfig): TConfig => {
  const env = getAtomizerEnv();
  const ci = process.env['CI'];
  const ciDefault = ci !== undefined && ci !== '';
  const processEnv = toStringEnv(process.env);

  return applyAtomizer(config, env, ciDefault, processEnv);
};
