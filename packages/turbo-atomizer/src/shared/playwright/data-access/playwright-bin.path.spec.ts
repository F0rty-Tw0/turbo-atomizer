import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resolvePlaywrightBin, resolvePlaywrightPackageJson } from './playwright-bin.path.ts';
import { fixtureDirectory } from '../../../test/utils/fixture-copy.spec.util.ts';

describe('FEATURE: Playwright bin path', (): void => {
  describe('GIVEN a test package that resolves @playwright/test', (): void => {
    it('WHEN the bin is resolved THEN it points at an existing file', (): void => {
      const packageDir = join(fixtureDirectory('basic'), 'apps/e2e');

      const bin = resolvePlaywrightBin(packageDir);

      expect(existsSync(bin)).toBe(true);
    });
  });

  describe('GIVEN a directory without @playwright/test', (): void => {
    let emptyDir: string;

    beforeEach(async (): Promise<void> => {
      emptyDir = await mkdtemp(join(tmpdir(), 'atomizer-no-playwright-'));
    });

    afterEach(async (): Promise<void> => {
      await rm(emptyDir, { force: true, recursive: true });
    });

    it('WHEN the manifest is resolved THEN the error says what to install and where', (): void => {
      const message = `@playwright/test is not installed in ${emptyDir}; add it to the package's devDependencies.`;

      expect((): string => resolvePlaywrightPackageJson(emptyDir)).toThrow(message);
    });
  });
});
