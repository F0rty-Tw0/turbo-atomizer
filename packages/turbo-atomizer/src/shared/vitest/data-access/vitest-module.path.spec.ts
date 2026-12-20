import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { fixtureDirectory } from '../../../test/utils/fixture-copy.spec.util.ts';
import { loadVitest } from './vitest-module.path.ts';

describe('FEATURE: vitest module path', (): void => {
  describe('GIVEN a test package that resolves vitest', (): void => {
    it('WHEN vitest is loaded THEN both its Node API and its config module are returned', async (): Promise<void> => {
      const packageDir = join(fixtureDirectory('vitest'), 'apps/unit');

      const vitest = await loadVitest(packageDir);

      expect(vitest.node.createVitest).toBeTypeOf('function');
      expect(vitest.config.configDefaults.reporters.length).toBeGreaterThan(0);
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

    it('WHEN vitest is loaded THEN the error says it is not installed there', async (): Promise<void> => {
      await expect(loadVitest(emptyDir)).rejects.toThrow(`vitest is not installed in ${emptyDir}`);
    });
  });
});
