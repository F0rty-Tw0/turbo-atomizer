import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { buildPackageContext } from './build-package-context.ts';
import type { BuildPackageContext } from './common/build-package.type.ts';
import { fixtureDirectory } from './test/utils/fixture-directory.spec.util.ts';

describe('FEATURE: build package context', (): void => {
  describe('GIVEN a public package that is not in PUBLIC_PACKAGES', (): void => {
    it('WHEN its context is built THEN it is refused as not a public release project', (): void => {
      const root = fixtureDirectory('unlisted-package');
      const build = (): BuildPackageContext => buildPackageContext(root, join(root, 'out'));

      expect(build).toThrow(`Not a public release project: ${root}`);
    });
  });
});
