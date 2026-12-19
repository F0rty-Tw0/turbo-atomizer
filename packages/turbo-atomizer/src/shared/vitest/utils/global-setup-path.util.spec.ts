import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { globalSetupPath } from './global-setup-path.util.ts';

describe('FEATURE: global setup path', (): void => {
  describe('GIVEN the module that exports withAtomizer', (): void => {
    it.each([
      ['vitest.js', 'vitest-global-setup.js'],
      ['vitest.cjs', 'vitest-global-setup.js'],
      ['vitest.ts', 'vitest-global-setup.ts']
    ])('WHEN it is %s THEN the setup module is %s in the same folder', (moduleName, setupName): void => {
      const path = globalSetupPath(join('/d', moduleName));

      expect(path).toBe(join('/d', setupName));
    });
  });
});
