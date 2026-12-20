import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { fixtureDirectory } from '../../../test/utils/fixture-copy.spec.util.ts';
import { getVitestVersion } from './vitest-version.path.ts';

describe('FEATURE: vitest version path', (): void => {
  describe('GIVEN a test package that resolves vitest', (): void => {
    it('WHEN the version is read THEN the installed version is returned', (): void => {
      const packageDir = join(fixtureDirectory('vitest'), 'apps/unit');

      const version = getVitestVersion(packageDir);

      expect(version).toBe('5.1.2');
    });
  });

  describe('GIVEN a directory without vitest', (): void => {
    let emptyDir: string;

    beforeAll(async (): Promise<void> => {
      emptyDir = await mkdtemp(join(tmpdir(), 'atomizer-no-vitest-'));
    });

    afterAll(async (): Promise<void> => {
      await rm(emptyDir, { force: true, recursive: true });
    });

    it('WHEN the version is read THEN the error says vitest is not installed there', (): void => {
      expect((): string => getVitestVersion(emptyDir)).toThrow(`vitest is not installed in ${emptyDir}`);
    });
  });
});
