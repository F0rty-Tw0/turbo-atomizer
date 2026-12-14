import { describe, expect, it } from 'vitest';

import { isPackageManifest } from './package-manifest.util.ts';

describe('FEATURE: package manifest check', (): void => {
  it('GIVEN an object with a string name and version WHEN it is checked THEN it is a package manifest', (): void => {
    const isManifest = isPackageManifest({ name: 'turbo-atomizer', version: '1.0.0' });

    expect(isManifest).toBe(true);
  });

  it('GIVEN an object without a version WHEN it is checked THEN it is not a package manifest', (): void => {
    const isManifest = isPackageManifest({ name: 'turbo-atomizer' });

    expect(isManifest).toBe(false);
  });

  it('GIVEN null WHEN it is checked THEN it is not a package manifest', (): void => {
    const isManifest = isPackageManifest(null);

    expect(isManifest).toBe(false);
  });
});
