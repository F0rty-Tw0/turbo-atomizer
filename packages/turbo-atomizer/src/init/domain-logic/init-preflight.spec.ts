import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ConfigInvalidException } from '../../shared/config/common/config-invalid.exception.ts';
import { RUNNER_ENTRIES_STUB } from '../../shared/runner/test/stubs/runner.stub.ts';
import { PeerVersionException } from '../../shared/workspace/common/peer-version.exception.ts';
import { UnknownLockfileException } from '../../shared/workspace/common/unknown-lockfile.exception.ts';
import type { FixtureCopy } from '../../test/common/fixture-copy.type.ts';
import { copyFixture, fixtureDirectory } from '../../test/utils/fixture-copy.spec.util.ts';
import { InitConflictException } from '../common/init-conflict.exception.ts';
import type { InitOptions, PeerVersions } from '../common/init.type.ts';
import { initDepsMock } from '../test/mocks/init.mock.ts';
import { PEER_VERSIONS_STUB } from '../test/stubs/init.stub.ts';
import { planInit } from './init-preflight.ts';

const PNPM_ROOT = fixtureDirectory('init-pnpm');
const PNPM_PACKAGE_DIR = join(PNPM_ROOT, 'apps/web-e2e');

const optionsFor = (packageDir: string, generatedDir?: string): InitOptions => {
  const options: InitOptions = { cliVersion: '0.1.0', entries: RUNNER_ENTRIES_STUB, generatedDir, packageDir };

  return options;
};

describe('FEATURE: init preflight', (): void => {
  describe('GIVEN the untouched init-pnpm fixture', (): void => {
    it('WHEN init is planned THEN the generated package, package manager and test turbo.json creation are planned', async (): Promise<void> => {
      const generated = { dir: 'tools/web-e2e-atoms', name: '@acme/web-e2e-atoms' };
      const turboJsonPlan: unknown = expect.objectContaining({ kind: 'create' });

      const plan = await planInit(optionsFor(PNPM_PACKAGE_DIR), initDepsMock().versions);

      expect(plan).toMatchObject({ generated, packageName: '@acme/web-e2e', pm: 'pnpm', root: PNPM_ROOT, turboJsonPlan });
    });

    it('WHEN init is planned THEN the versions are read with the configured runner', async (): Promise<void> => {
      const { versions } = initDepsMock();
      const runner: unknown = expect.objectContaining({ name: 'playwright' });

      await planInit(optionsFor(PNPM_PACKAGE_DIR), versions);

      expect(versions).toHaveBeenCalledWith(PNPM_ROOT, PNPM_PACKAGE_DIR, runner);
    });

    it('WHEN init is planned with --generated-dir THEN that dir is used without its trailing slash', async (): Promise<void> => {
      const plan = await planInit(optionsFor(PNPM_PACKAGE_DIR, 'tools/custom/'), initDepsMock().versions);

      expect(plan.generated.dir).toBe('tools/custom');
    });

    it('WHEN init is planned with an absolute --generated-dir THEN it rejects with InitConflictException', async (): Promise<void> => {
      const planning = planInit(optionsFor(PNPM_PACKAGE_DIR, '/abs-gen'), initDepsMock().versions);

      await expect(planning).rejects.toThrow(InitConflictException);
      await expect(planning).rejects.toThrow('generated dir "/abs-gen" must be a relative path inside the workspace root');
    });

    it('WHEN init is planned with a --generated-dir outside the workspace root THEN it rejects with InitConflictException', async (): Promise<void> => {
      const planning = planInit(optionsFor(PNPM_PACKAGE_DIR, '../outside-gen'), initDepsMock().versions);

      await expect(planning).rejects.toThrow(InitConflictException);
      await expect(planning).rejects.toThrow('generated dir "../outside-gen" must be a relative path inside the workspace root');
    });
    it('WHEN turbo is above the tested range THEN the plan carries the warning', async (): Promise<void> => {
      const untested: PeerVersions = { ...PEER_VERSIONS_STUB, turbo: '2.12.0' };
      const { versions } = initDepsMock();

      vi.mocked(versions).mockResolvedValue(untested);

      const plan = await planInit(optionsFor(PNPM_PACKAGE_DIR), versions);

      expect(plan.warnings).toStrictEqual([expect.stringContaining('turbo 2.12.0 is outside the tested range')]);
    });

    it('WHEN Playwright is below the minimum THEN it rejects with PeerVersionException', async (): Promise<void> => {
      const tooOld: PeerVersions = { ...PEER_VERSIONS_STUB, runner: '1.55.0' };
      const { versions } = initDepsMock();

      vi.mocked(versions).mockResolvedValue(tooOld);

      const planning = planInit(optionsFor(PNPM_PACKAGE_DIR), versions);

      await expect(planning).rejects.toBeInstanceOf(PeerVersionException);
    });

    it('WHEN init is planned for the workspace root, which has no Playwright config THEN it rejects with InitConflictException', async (): Promise<void> => {
      const planning = planInit(optionsFor(PNPM_ROOT), initDepsMock().versions);

      await expect(planning).rejects.toBeInstanceOf(InitConflictException);
    });
  });

  describe('GIVEN a workspace with only a yarn.lock', (): void => {
    it('WHEN init is planned THEN it rejects with UnknownLockfileException naming yarn.lock', async (): Promise<void> => {
      const packageDir = join(fixtureDirectory('init-yarn'), 'apps/web-e2e');

      const planning = planInit(optionsFor(packageDir), initDepsMock().versions);

      await expect(planning).rejects.toThrow(UnknownLockfileException);
      await expect(planning).rejects.toThrow('found yarn.lock');
    });
  });

  describe('GIVEN an init-pnpm copy', (): void => {
    let copy: FixtureCopy;
    let packageDir: string;

    beforeEach(async (): Promise<void> => {
      copy = await copyFixture('init-pnpm');
      packageDir = join(copy.directory, 'apps/web-e2e');
    });

    afterEach(async (): Promise<void> => {
      await copy.dispose();
    });

    it('WHEN the config sets generatedPackage and no --generated-dir is passed THEN the configured dir is used', async (): Promise<void> => {
      await writeFile(join(packageDir, 'turbo-atomizer.json'), '{ "generatedPackage": "tools/x-atoms" }\n');

      const plan = await planInit(optionsFor(packageDir), initDepsMock().versions);

      expect(plan.generated.dir).toBe('tools/x-atoms');
    });

    it('WHEN --generated-dir differs from the configured generatedPackage THEN it rejects with InitConflictException', async (): Promise<void> => {
      await writeFile(join(packageDir, 'turbo-atomizer.json'), '{ "generatedPackage": "tools/x-atoms" }\n');

      const planning = planInit(optionsFor(packageDir, 'tools/y-atoms'), initDepsMock().versions);

      await expect(planning).rejects.toThrow(
        'the atomizer config sets generatedPackage "tools/x-atoms" but --generated-dir is "tools/y-atoms"'
      );
    });

    it('WHEN the config sets generatedPackage to the default dir and --generated-dir differs THEN it rejects with InitConflictException', async (): Promise<void> => {
      await writeFile(join(packageDir, 'turbo-atomizer.json'), '{ "generatedPackage": "tools/web-e2e-atoms" }\n');

      const planning = planInit(optionsFor(packageDir, 'tools/y-atoms'), initDepsMock().versions);

      await expect(planning).rejects.toThrow(
        'the atomizer config sets generatedPackage "tools/web-e2e-atoms" but --generated-dir is "tools/y-atoms"'
      );
    });

    it('WHEN the atomizer config is invalid and the package has no Playwright config THEN it rejects with ConfigInvalidException', async (): Promise<void> => {
      await writeFile(join(copy.directory, 'turbo-atomizer.json'), '{\n');

      const planning = planInit(optionsFor(copy.directory), initDepsMock().versions);

      await expect(planning).rejects.toBeInstanceOf(ConfigInvalidException);
    });

    it('WHEN the atomizer config is invalid and Playwright is below the minimum THEN it rejects with ConfigInvalidException', async (): Promise<void> => {
      const tooOld: PeerVersions = { ...PEER_VERSIONS_STUB, runner: '1.55.0' };
      const { versions } = initDepsMock();

      vi.mocked(versions).mockResolvedValue(tooOld);
      await writeFile(join(packageDir, 'turbo-atomizer.json'), '{\n');

      const planning = planInit(optionsFor(packageDir), versions);

      await expect(planning).rejects.toBeInstanceOf(ConfigInvalidException);
    });

    it('WHEN the config does not set generatedPackage and --generated-dir is passed THEN that dir is used', async (): Promise<void> => {
      await writeFile(join(packageDir, 'turbo-atomizer.json'), '{}\n');

      const plan = await planInit(optionsFor(packageDir, 'tools/y-atoms'), initDepsMock().versions);

      expect(plan.generated.dir).toBe('tools/y-atoms');
    });

    it('WHEN the test package has an e2e-ci script THEN it rejects with InitConflictException naming the script', async (): Promise<void> => {
      await writeFile(join(packageDir, 'package.json'), '{ "name": "@acme/web-e2e", "scripts": { "e2e-ci": "playwright test" } }\n');

      const planning = planInit(optionsFor(packageDir), initDepsMock().versions);

      await expect(planning).rejects.toThrow(/script named "e2e-ci"/);
    });

    it('WHEN the test package.json has no name THEN it rejects with InitConflictException', async (): Promise<void> => {
      await writeFile(join(packageDir, 'package.json'), '{ "private": true }\n');

      const planning = planInit(optionsFor(packageDir), initDepsMock().versions);

      await expect(planning).rejects.toThrow(/has no "name"/);
    });

    it('WHEN the generated dir holds another package THEN it rejects with InitConflictException', async (): Promise<void> => {
      const generatedDir = join(copy.directory, 'tools/web-e2e-atoms');

      await mkdir(generatedDir, { recursive: true });
      await writeFile(join(generatedDir, 'package.json'), '{ "name": "@acme/other" }\n');

      const planning = planInit(optionsFor(packageDir), initDepsMock().versions);

      await expect(planning).rejects.toThrow(/holds @acme\/other/);
    });

    it('WHEN a negated workspace glob excludes the generated dir THEN it rejects with InitConflictException naming the glob', async (): Promise<void> => {
      await writeFile(
        join(copy.directory, 'pnpm-workspace.yaml'),
        "packages:\n  - 'apps/*'\n  - 'tools/*'\n  - '!tools/web-e2e-atoms'\n"
      );

      const planning = planInit(optionsFor(packageDir), initDepsMock().versions);

      await expect(planning).rejects.toThrow(InitConflictException);
      await expect(planning).rejects.toThrow('"!tools/web-e2e-atoms"');
    });
  });
});
