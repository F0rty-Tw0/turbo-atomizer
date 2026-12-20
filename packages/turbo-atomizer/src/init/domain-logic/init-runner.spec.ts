import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { RunnerName } from '../../shared/runner/common/runner.type.ts';
import { RUNNER_ENTRIES_STUB } from '../../shared/runner/test/stubs/runner.stub.ts';
import { InitConflictException } from '../common/init-conflict.exception.ts';
import type { InitRunner } from '../common/init.type.ts';
import { resolveInitRunner } from './init-runner.ts';

type PickCase = {
  readonly configFile: string;
  readonly files: string[];
  readonly name: RunnerName;
  readonly runnerName: RunnerName | undefined;
};

type ErrorCase = {
  readonly details: string;
  readonly files: string[];
  readonly runnerName: RunnerName | undefined;
};

type AtomizerConfigContent = Record<string, string>;

type ConfiguredCase = {
  readonly config: AtomizerConfigContent;
};

type ConfiguredPickCase = ConfiguredCase & PickCase;

type ConfiguredErrorCase = ConfiguredCase & ErrorCase;

const PLAYWRIGHT_FILE = 'playwright.config.ts';
const VITEST_FILE = 'vitest.config.ts';
const VITE_FILE = 'vite.config.ts';
const VITEST_CONFIG: AtomizerConfigContent = { runner: 'vitest' };

const PLAYWRIGHT_MISSING =
  'has no config file (looked for playwright.config.*); run init in the test package or pass --package <dir>.';
const VITEST_MISSING =
  'has no config file (looked for vitest.config.*, vite.config.*); run init in the test package or pass --package <dir>.';
const ALL_MISSING =
  'has no config file (looked for playwright.config.*, vitest.config.*, vite.config.*); run init in the test package or pass --package <dir>.';
const TWO_RUNNERS = 'has config files of Playwright and vitest; pass --runner playwright or --runner vitest.';

describe('FEATURE: init runner', (): void => {
  let packageDir: string;

  const writeConfigs = async (files: string[]): Promise<void> => {
    for (const file of files) {
      await writeFile(join(packageDir, file), 'export default {};\n');
    }
  };

  const writeAtomizerConfig = async (config: AtomizerConfigContent): Promise<void> => {
    await writeFile(join(packageDir, 'turbo-atomizer.json'), JSON.stringify(config));
  };

  const writePackageJsonConfig = async (config: AtomizerConfigContent): Promise<void> => {
    await writeFile(join(packageDir, 'package.json'), JSON.stringify({ 'turbo-atomizer': config }));
  };

  const resolveRunner = async (runnerName: RunnerName | undefined): Promise<InitRunner> => {
    return resolveInitRunner(packageDir, { cliVersion: '0.1.0', entries: RUNNER_ENTRIES_STUB, packageDir, runnerName });
  };

  beforeEach(async (): Promise<void> => {
    packageDir = await mkdtemp(join(tmpdir(), 'atomizer-init-runner-'));
  });

  afterEach(async (): Promise<void> => {
    await rm(packageDir, { force: true, recursive: true });
  });

  describe('GIVEN a package without an atomizer config', (): void => {
    const pickCases: PickCase[] = [
      { configFile: PLAYWRIGHT_FILE, files: [PLAYWRIGHT_FILE], name: 'playwright', runnerName: undefined },
      { configFile: PLAYWRIGHT_FILE, files: [PLAYWRIGHT_FILE], name: 'playwright', runnerName: 'playwright' },
      { configFile: PLAYWRIGHT_FILE, files: [PLAYWRIGHT_FILE, VITE_FILE], name: 'playwright', runnerName: undefined },
      { configFile: PLAYWRIGHT_FILE, files: [PLAYWRIGHT_FILE, VITE_FILE], name: 'playwright', runnerName: 'playwright' },
      { configFile: VITE_FILE, files: [PLAYWRIGHT_FILE, VITE_FILE], name: 'vitest', runnerName: 'vitest' },
      { configFile: VITEST_FILE, files: [VITEST_FILE], name: 'vitest', runnerName: undefined },
      { configFile: VITEST_FILE, files: [VITEST_FILE], name: 'vitest', runnerName: 'vitest' },
      { configFile: VITE_FILE, files: [VITE_FILE], name: 'vitest', runnerName: undefined },
      { configFile: VITE_FILE, files: [VITE_FILE], name: 'vitest', runnerName: 'vitest' },
      { configFile: PLAYWRIGHT_FILE, files: [PLAYWRIGHT_FILE, VITEST_FILE], name: 'playwright', runnerName: 'playwright' },
      { configFile: VITEST_FILE, files: [PLAYWRIGHT_FILE, VITEST_FILE], name: 'vitest', runnerName: 'vitest' }
    ];

    it.each(pickCases)(
      'WHEN it has $files and --runner is $runnerName THEN the runner is $name with $configFile',
      async ({ configFile, files, name, runnerName }): Promise<void> => {
        await writeConfigs(files);

        const picked = await resolveRunner(runnerName);

        expect(picked.runner.name).toBe(name);
        expect(picked.loaded.config).toMatchObject({ configFile, runner: name });
        expect(picked.loaded.source).toBe('default');
      }
    );

    const errorCases: ErrorCase[] = [
      { details: VITEST_MISSING, files: [PLAYWRIGHT_FILE], runnerName: 'vitest' },
      { details: PLAYWRIGHT_MISSING, files: [VITEST_FILE], runnerName: 'playwright' },
      { details: PLAYWRIGHT_MISSING, files: [VITE_FILE], runnerName: 'playwright' },
      { details: TWO_RUNNERS, files: [PLAYWRIGHT_FILE, VITEST_FILE], runnerName: undefined },
      { details: ALL_MISSING, files: [], runnerName: undefined },
      { details: PLAYWRIGHT_MISSING, files: [], runnerName: 'playwright' },
      { details: VITEST_MISSING, files: [], runnerName: 'vitest' }
    ];

    it.each(errorCases)(
      'WHEN it has $files and --runner is $runnerName THEN init stops: $details',
      async ({ details, files, runnerName }): Promise<void> => {
        await writeConfigs(files);

        const picking = resolveRunner(runnerName);

        await expect(picking).rejects.toStrictEqual(new InitConflictException(packageDir, details));
      }
    );
  });

  describe('GIVEN a package with an atomizer config', (): void => {
    const wantsVitest =
      'the atomizer config uses the playwright runner, but --runner is vitest; set "runner": "vitest" in the atomizer config or drop --runner.';
    const wantsPlaywright =
      'the atomizer config uses the vitest runner, but --runner is playwright; set "runner": "playwright" in the atomizer config or drop --runner.';
    const foundVitest = 'has no playwright.config.ts; found vitest.config.ts, so set "runner": "vitest" in the atomizer config.';
    const foundPlaywright =
      'has no vitest.config.ts; found playwright.config.ts, so set "runner": "playwright" in the atomizer config.';
    const goneFile = 'has no gone.config.ts; set "playwrightConfig" in the atomizer config to the right file.';
    const goneVitestFile = 'has no gone.config.ts; set "vitestConfig" in the atomizer config to the right file.';

    const bothPlacesPickCases: ConfiguredPickCase[] = [
      { config: {}, configFile: PLAYWRIGHT_FILE, files: [PLAYWRIGHT_FILE, VITEST_FILE], name: 'playwright', runnerName: undefined },
      { config: VITEST_CONFIG, configFile: VITEST_FILE, files: [VITEST_FILE], name: 'vitest', runnerName: undefined },
      { config: VITEST_CONFIG, configFile: VITEST_FILE, files: [VITEST_FILE], name: 'vitest', runnerName: 'vitest' }
    ];
    const customPlaywright: AtomizerConfigContent = { playwrightConfig: 'e2e.config.ts' };
    const customVitest: AtomizerConfigContent = { runner: 'vitest', vitestConfig: 'unit.config.ts' };
    const filePickCases: ConfiguredPickCase[] = [
      ...bothPlacesPickCases,
      { config: customPlaywright, configFile: 'e2e.config.ts', files: ['e2e.config.ts'], name: 'playwright', runnerName: undefined },
      { config: customVitest, configFile: 'unit.config.ts', files: ['unit.config.ts'], name: 'vitest', runnerName: undefined }
    ];

    it.each(filePickCases)(
      'WHEN turbo-atomizer.json is $config, it has $files and --runner is $runnerName THEN the runner is $name with $configFile',
      async ({ config, configFile, files, name, runnerName }): Promise<void> => {
        await writeConfigs(files);
        await writeAtomizerConfig(config);

        const picked = await resolveRunner(runnerName);

        expect(picked.runner.name).toBe(name);
        expect(picked.loaded.config).toMatchObject({ configFile, runner: name });
        expect(picked.loaded.source).toBe('file');
      }
    );

    it.each(bothPlacesPickCases)(
      'WHEN the package.json key is $config, it has $files and --runner is $runnerName THEN the runner is $name with $configFile',
      async ({ config, configFile, files, name, runnerName }): Promise<void> => {
        await writeConfigs(files);
        await writePackageJsonConfig(config);

        const picked = await resolveRunner(runnerName);

        expect(picked.runner.name).toBe(name);
        expect(picked.loaded.config).toMatchObject({ configFile, runner: name });
        expect(picked.loaded.source).toBe('package-json');
      }
    );

    const goneConfig: AtomizerConfigContent = { playwrightConfig: 'gone.config.ts' };
    const goneVitestConfig: AtomizerConfigContent = { runner: 'vitest', vitestConfig: 'gone.config.ts' };
    const errorCases: ConfiguredErrorCase[] = [
      { config: {}, details: wantsVitest, files: [PLAYWRIGHT_FILE], runnerName: 'vitest' },
      { config: VITEST_CONFIG, details: wantsPlaywright, files: [VITEST_FILE], runnerName: 'playwright' },
      { config: {}, details: foundVitest, files: [VITEST_FILE], runnerName: undefined },
      { config: VITEST_CONFIG, details: foundPlaywright, files: [PLAYWRIGHT_FILE], runnerName: undefined },
      { config: goneConfig, details: goneFile, files: [PLAYWRIGHT_FILE], runnerName: undefined },
      { config: goneConfig, details: goneFile, files: [VITEST_FILE], runnerName: undefined },
      { config: goneVitestConfig, details: goneVitestFile, files: [PLAYWRIGHT_FILE], runnerName: undefined }
    ];

    it.each(errorCases)(
      'WHEN turbo-atomizer.json is $config, it has $files and --runner is $runnerName THEN init stops: $details',
      async ({ config, details, files, runnerName }): Promise<void> => {
        await writeConfigs(files);
        await writeAtomizerConfig(config);

        const picking = resolveRunner(runnerName);

        await expect(picking).rejects.toStrictEqual(new InitConflictException(packageDir, details));
      }
    );

    it('WHEN the package.json key is {} and --runner is vitest THEN init stops and names the field to set', async (): Promise<void> => {
      await writeConfigs([PLAYWRIGHT_FILE]);
      await writePackageJsonConfig({});

      const picking = resolveRunner('vitest');

      await expect(picking).rejects.toStrictEqual(new InitConflictException(packageDir, wantsVitest));
    });
  });
});
