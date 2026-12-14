import { describe, expect, it } from 'vitest';

import { soleReleaseProject } from './release-project.util.ts';

describe('FEATURE: sole release project', (): void => {
  it('GIVEN one public package WHEN the release project is picked THEN it is that package', (): void => {
    const project = soleReleaseProject(['turbo-atomizer']);

    expect(project).toBe('turbo-atomizer');
  });

  it('GIVEN two public packages WHEN the release project is picked THEN it is refused', (): void => {
    const pick = (): string => soleReleaseProject(['turbo-atomizer', 'second-package']);

    expect(pick).toThrow('Release expects exactly one public package, got 2.');
  });

  it('GIVEN no public package WHEN the release project is picked THEN it is refused', (): void => {
    const pick = (): string => soleReleaseProject([]);

    expect(pick).toThrow('Release expects exactly one public package, got 0.');
  });
});
