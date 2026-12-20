import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RUNNER_ENTRIES_STUB } from '../../shared/runner/test/stubs/runner.stub.ts';
import { PeerVersionException } from '../../shared/workspace/common/peer-version.exception.ts';
import { readGeneratedTasks } from '../../sync/test/utils/generated-turbo-json.spec.util.ts';
import type { FixtureCopy } from '../../test/common/fixture-copy.type.ts';
import { copyFixture, readFixtureTree } from '../../test/utils/fixture-copy.spec.util.ts';
import { InitConflictException } from '../common/init-conflict.exception.ts';
import type { InitDeps, InitOptions } from '../common/init.type.ts';
import { initDepsMock } from '../test/mocks/init.mock.ts';
import { PEER_VERSIONS_STUB } from '../test/stubs/init.stub.ts';
import { initPackage } from './init.ts';

const LIST_TIMEOUT_MS = 60_000;

const VITEST_CONFIG = 'export default { test: {} };\n';

describe('FEATURE: init one vitest package', (): void => {
  let copy: FixtureCopy;
  let deps: InitDeps;
  let options: InitOptions;
  let packageDir: string;

  const readPackageFile = async (name: string): Promise<string> => readFile(join(packageDir, name), 'utf8');

  const installVitest = (runner: string): void => {
    vi.mocked(deps.versions).mockResolvedValue({ ...PEER_VERSIONS_STUB, runner });
  };

  beforeEach(async (): Promise<void> => {
    copy = await copyFixture('init-pnpm');
    deps = initDepsMock();
    installVitest('5.1.2');
    packageDir = join(copy.directory, 'apps/web-e2e');
    options = { cliVersion: '0.1.0', entries: RUNNER_ENTRIES_STUB, packageDir };
    await writeFile(join(packageDir, 'vitest.config.ts'), VITEST_CONFIG);
  });

  afterEach(async (): Promise<void> => {
    await copy.dispose();
  });

  describe('GIVEN a package with only a vitest config', (): void => {
    beforeEach(async (): Promise<void> => {
      await rm(join(packageDir, 'playwright.config.ts'));
    });

    it(
      'WHEN init runs THEN turbo-atomizer.json names the runner and the generated package',
      async (): Promise<void> => {
        await initPackage(options, deps);

        const config: unknown = JSON.parse(await readPackageFile('turbo-atomizer.json'));

        expect(config).toStrictEqual({ runner: 'vitest', generatedPackage: 'tools/web-e2e-atoms' });
      },
      LIST_TIMEOUT_MS
    );

    it(
      'WHEN init runs THEN it syncs right away and leaves no next steps',
      async (): Promise<void> => {
        const report = await initPackage(options, deps);
        const tasks = await readGeneratedTasks(join(copy.directory, 'tools/web-e2e-atoms/turbo.json'));

        expect(report.nextSteps).toStrictEqual([]);
        expect(report.sync).toBeDefined();
        expect(Object.keys(tasks)).toContain('e2e-ci--tests/home.spec.ts');
      },
      LIST_TIMEOUT_MS
    );

    it(
      'WHEN init runs THEN the peer versions are read for vitest',
      async (): Promise<void> => {
        const vitestRunner: unknown = expect.objectContaining({ name: 'vitest' });

        await initPackage(options, deps);

        expect(deps.versions).toHaveBeenCalledWith(copy.directory, packageDir, vitestRunner);
      },
      LIST_TIMEOUT_MS
    );

    it(
      'WHEN vitest is above the tested range THEN init works and warns once',
      async (): Promise<void> => {
        const vitestWarning: unknown = expect.stringContaining('vitest 6.0.0');

        installVitest('6.0.0');

        const report = await initPackage(options, deps);

        expect(report.changes).not.toStrictEqual([]);
        expect(report.warnings).toStrictEqual([vitestWarning]);
      },
      LIST_TIMEOUT_MS
    );

    it('WHEN vitest is below the minimum THEN init rejects and writes nothing', async (): Promise<void> => {
      const before = await readFixtureTree(copy.directory);

      installVitest('5.1.1');

      const running = initPackage(options, deps);

      await expect(running).rejects.toBeInstanceOf(PeerVersionException);
      await expect(readFixtureTree(copy.directory)).resolves.toStrictEqual(before);
    });

    it(
      'WHEN init runs a second time THEN nothing changes',
      async (): Promise<void> => {
        await initPackage(options, deps);

        const before = await readFixtureTree(copy.directory);

        const report = await initPackage(options, deps);

        expect(report.changes).toStrictEqual([]);
        await expect(readFixtureTree(copy.directory)).resolves.toStrictEqual(before);
      },
      LIST_TIMEOUT_MS
    );
  });

  describe('GIVEN a package with a Playwright and a vitest config', (): void => {
    it('WHEN init runs THEN it rejects and writes nothing', async (): Promise<void> => {
      const before = await readFixtureTree(copy.directory);

      const running = initPackage(options, deps);

      await expect(running).rejects.toBeInstanceOf(InitConflictException);
      await expect(readFixtureTree(copy.directory)).resolves.toStrictEqual(before);
    });

    it(
      'WHEN it already has a turbo-atomizer.json THEN init works and keeps that file as it is',
      async (): Promise<void> => {
        const atomizerConfig = '{ "task":   "e2e-ci" }';

        await writeFile(join(packageDir, 'turbo-atomizer.json'), atomizerConfig);

        const report = await initPackage(options, deps);

        expect(report.changes).not.toStrictEqual([]);
        await expect(readPackageFile('turbo-atomizer.json')).resolves.toBe(atomizerConfig);
      },
      LIST_TIMEOUT_MS
    );
  });
});
