import { dirname, extname, join } from 'node:path';

const SETUP_MODULE = 'vitest-global-setup';

/** The global setup module next to `modulePath`, the module that exports `withAtomizer`. It is published as ESM only, so `.cjs` gets `.js` too. */
export const globalSetupPath = (modulePath: string): string => {
  const extension = extname(modulePath) === '.ts' ? '.ts' : '.js';

  return join(dirname(modulePath), `${SETUP_MODULE}${extension}`);
};
