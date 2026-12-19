import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { loadAtomizerConfig } from './atomizer-config.ts';
import type { AtomizerConfig } from '../common/atomizer-config.type.ts';
import { ConfigConflictException } from '../common/config-conflict.exception.ts';
import { ConfigInvalidException } from '../common/config-invalid.exception.ts';
import { configFixtureDir } from '../test/utils/config-fixture.spec.util.ts';

describe('FEATURE: atomizer config loading', (): void => {
  describe('GIVEN a package with turbo-atomizer.json', (): void => {
    describe('WHEN the config is loaded', (): void => {
      it('THEN the source is file', async (): Promise<void> => {
        const loaded = await loadAtomizerConfig(configFixtureDir('file-config'));

        expect(loaded.source).toBe('file');
      });

      it('THEN generatedPackage is marked as set by the config', async (): Promise<void> => {
        const loaded = await loadAtomizerConfig(configFixtureDir('file-config'));

        expect(loaded.hasGeneratedPackage).toBe(true);
      });

      it('THEN the file fields are merged over the defaults', async (): Promise<void> => {
        const server = { idleMs: 5000 };
        const uncached = { patterns: ['**/*.live.spec.ts'] };
        const expected: AtomizerConfig = {
          configFile: 'playwright.config.mjs',
          dependsOn: ['^build'],
          env: [],
          extraInputs: [],
          failOnFlaky: true,
          generatedPackage: 'tools/custom-atoms',
          passThroughEnv: [],
          runner: 'playwright',
          server,
          snapshotGlobs: ['**/*-snapshots/**'],
          specGlobs: ['**/*.{e2e,spec,test}.{ts,tsx,js,jsx,mts,cts,mjs,cjs}'],
          task: 'e2e',
          uncached
        };

        const loaded = await loadAtomizerConfig(configFixtureDir('file-config'));

        expect(loaded.config).toStrictEqual(expected);
      });
    });
  });

  describe('GIVEN a package with a "turbo-atomizer" key in package.json', (): void => {
    describe('WHEN the config is loaded', (): void => {
      it('THEN the source is package-json', async (): Promise<void> => {
        const loaded = await loadAtomizerConfig(configFixtureDir('package-json-config'));

        expect(loaded.source).toBe('package-json');
      });

      it('THEN the key fields are applied', async (): Promise<void> => {
        const loaded = await loadAtomizerConfig(configFixtureDir('package-json-config'));

        expect(loaded.config).toMatchObject({ configFile: 'e2e.config.ts', runner: 'playwright', task: 'smoke' });
        expect(loaded.config).not.toHaveProperty('playwrightConfig');
      });

      it('THEN generatedPackage is not marked as set, since the key leaves it out', async (): Promise<void> => {
        const loaded = await loadAtomizerConfig(configFixtureDir('package-json-config'));

        expect(loaded.hasGeneratedPackage).toBe(false);
      });
    });
  });

  describe('GIVEN packages with and without their own config file field', (): void => {
    const ownFieldCases = [
      { fixture: 'package-json-config', hasConfigFileField: true },
      { fixture: 'vitest-custom', hasConfigFileField: true },
      { fixture: 'vitest-config', hasConfigFileField: false },
      { fixture: 'no-config', hasConfigFileField: false }
    ];

    it.each(ownFieldCases)(
      'WHEN the config of $fixture is loaded THEN hasConfigFileField is $hasConfigFileField',
      async ({ fixture, hasConfigFileField }): Promise<void> => {
        const loaded = await loadAtomizerConfig(configFixtureDir(fixture));

        expect(loaded.hasConfigFileField).toBe(hasConfigFileField);
      }
    );
  });

  describe('GIVEN a package with both turbo-atomizer.json and a package.json key', (): void => {
    it('WHEN the config is loaded THEN it rejects with ConfigConflictException', async (): Promise<void> => {
      const loading = loadAtomizerConfig(configFixtureDir('both-configs'));

      await expect(loading).rejects.toBeInstanceOf(ConfigConflictException);
    });
  });

  describe('GIVEN a package with no atomizer config and no Playwright config', (): void => {
    describe('WHEN the config is loaded', (): void => {
      it('THEN the source is default', async (): Promise<void> => {
        const loaded = await loadAtomizerConfig(configFixtureDir('no-config'));

        expect(loaded.source).toBe('default');
      });

      it('THEN every field holds its default', async (): Promise<void> => {
        const server = { idleMs: 5000 };
        const uncached = { patterns: [] };
        const expected: AtomizerConfig = {
          configFile: 'playwright.config.ts',
          dependsOn: ['^build'],
          env: [],
          extraInputs: [],
          failOnFlaky: false,
          generatedPackage: 'tools/no-config-atoms',
          passThroughEnv: [],
          runner: 'playwright',
          server,
          snapshotGlobs: ['**/*-snapshots/**'],
          specGlobs: ['**/*.{e2e,spec,test}.{ts,tsx,js,jsx,mts,cts,mjs,cjs}'],
          task: 'e2e-ci',
          uncached
        };

        const loaded = await loadAtomizerConfig(configFixtureDir('no-config'));

        expect(loaded.config).toStrictEqual(expected);
      });
    });
  });

  describe('GIVEN a package that uses the vitest runner', (): void => {
    const vitestSnapshotGlobs = ['**/__snapshots__/**/*.snap'];
    const vitestCases = [
      { configFile: 'vitest.config.mts', fixture: 'vitest-config', snapshotGlobs: vitestSnapshotGlobs },
      { configFile: 'vite.config.ts', fixture: 'vitest-vite-only', snapshotGlobs: vitestSnapshotGlobs },
      { configFile: 'unit.config.ts', fixture: 'vitest-custom', snapshotGlobs: ['snaps/**'] }
    ];

    it.each(vitestCases)(
      'WHEN the config of $fixture is loaded THEN configFile is $configFile and snapshotGlobs is $snapshotGlobs',
      async ({ configFile, fixture, snapshotGlobs }): Promise<void> => {
        const { config } = await loadAtomizerConfig(configFixtureDir(fixture));

        expect(config).toMatchObject({ runner: 'vitest', configFile, snapshotGlobs });
        expect(config).not.toHaveProperty('vitestConfig');
      }
    );
  });

  describe('GIVEN a package that sets the config field of another runner', (): void => {
    const wrongFieldCases = [
      {
        fixture: 'vitest-wrong-field',
        message: '"playwrightConfig" needs "runner": "playwright"; this package uses "vitest"'
      },
      {
        fixture: 'playwright-wrong-field',
        message: '"vitestConfig" needs "runner": "vitest"; this package uses "playwright"'
      }
    ];

    it.each(wrongFieldCases)(
      'WHEN the config of $fixture is loaded THEN the error names the field and its runner',
      async ({ fixture, message }): Promise<void> => {
        const loading = loadAtomizerConfig(configFixtureDir(fixture));

        await expect(loading).rejects.toBeInstanceOf(ConfigInvalidException);
        await expect(loading).rejects.toThrow(message);
      }
    );

    it.each(wrongFieldCases)(
      'WHEN the config of $fixture is loaded THEN the error names the config file',
      async ({ fixture }): Promise<void> => {
        const packageDir = configFixtureDir(fixture);

        const loading = loadAtomizerConfig(packageDir);

        await expect(loading).rejects.toThrow(join(packageDir, 'turbo-atomizer.json'));
      }
    );
  });

  describe('GIVEN a turbo-atomizer.json with { "task": 3 }', (): void => {
    describe('WHEN the config is loaded', (): void => {
      it('THEN it rejects with ConfigInvalidException', async (): Promise<void> => {
        const loading = loadAtomizerConfig(configFixtureDir('invalid-config'));

        await expect(loading).rejects.toBeInstanceOf(ConfigInvalidException);
      });

      it('THEN the message names the task field', async (): Promise<void> => {
        const loading = loadAtomizerConfig(configFixtureDir('invalid-config'));

        await expect(loading).rejects.toThrow(/task/);
      });
    });
  });

  describe('GIVEN a package.json key with { "task": 3 }', (): void => {
    it('WHEN the config is loaded THEN the message names the package.json key', async (): Promise<void> => {
      const loading = loadAtomizerConfig(configFixtureDir('invalid-package-json-config'));

      await expect(loading).rejects.toThrow(/package\.json "turbo-atomizer"/);
    });
  });
});
