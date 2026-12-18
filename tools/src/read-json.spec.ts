import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { readJson } from './read-json.ts';
import { fixtureDirectory } from './test/utils/fixture-directory.spec.util.ts';

describe('FEATURE: read JSON', (): void => {
  it('GIVEN a JSON file WHEN it is read THEN its parsed value is returned', (): void => {
    const path = join(fixtureDirectory('unlisted-package'), 'package.json');

    const value = readJson(path);

    expect(value).toStrictEqual({ name: 'unlisted-package', version: '1.0.0' });
  });
});
