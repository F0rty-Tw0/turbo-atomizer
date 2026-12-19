import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resolveRunnerManifest } from './runner-manifest.path.ts';
import { fixtureDirectory } from '../../../test/utils/fixture-copy.spec.util.ts';
import { RunnerMissingException } from '../common/runner-missing.exception.ts';
import type { Runner } from '../common/runner.type.ts';

const execFileAsync = promisify(execFile);

const PACKAGE_NAMES: Runner['packageName'][] = ['@playwright/test', 'vitest'];
const NODE_MODULES = resolve(import.meta.dirname, '../../../../node_modules');
const MODULE_URL = pathToFileURL(join(import.meta.dirname, 'runner-manifest.path.ts')).href;

const RESOLVE_SCRIPT = `
  const { resolveRunnerManifest } = await import(process.argv[1]);
  try { console.log(resolveRunnerManifest(process.argv[2], process.argv[3])); } catch (error) { console.log(error.name); }
`;

describe('FEATURE: runner manifest path', (): void => {
  describe.each(PACKAGE_NAMES)('GIVEN a test package that resolves %s', (packageName): void => {
    it('WHEN the manifest is resolved THEN it is the real path of the installed one', async (): Promise<void> => {
      const packageDir = join(fixtureDirectory('basic'), 'apps/e2e');
      const installed = await realpath(join(NODE_MODULES, packageName, 'package.json'));

      const manifestPath = resolveRunnerManifest(packageName, packageDir);

      expect(manifestPath).toBe(installed);
    });
  });

  describe.each(PACKAGE_NAMES)('GIVEN a directory without %s', (packageName): void => {
    let emptyDir: string;

    const missingError = (): unknown => {
      try {
        return resolveRunnerManifest(packageName, emptyDir);
      } catch (error) {
        return error;
      }
    };

    beforeEach(async (): Promise<void> => {
      emptyDir = await mkdtemp(join(tmpdir(), 'atomizer-no-runner-'));
    });

    afterEach(async (): Promise<void> => {
      vi.unstubAllEnvs();
      await rm(emptyDir, { force: true, recursive: true });
    });

    it('WHEN the manifest is resolved THEN the error says what to install and keeps the first error as cause', (): void => {
      const error = missingError();
      const cause: unknown = expect.objectContaining({ code: 'ERR_MODULE_NOT_FOUND' });

      expect(error).toBeInstanceOf(RunnerMissingException);
      expect(error).toHaveProperty(
        'message',
        `${packageName} is not installed in ${emptyDir}; add it to the package's devDependencies.`
      );
      expect(error).toHaveProperty('cause', cause);
    });

    it('WHEN an uninstall left its empty folder in node_modules THEN the error says what to install too', async (): Promise<void> => {
      await mkdir(join(emptyDir, 'node_modules', packageName), { recursive: true });

      const error = missingError();
      const cause: unknown = expect.objectContaining({ code: 'ENOENT' });

      expect(error).toBeInstanceOf(RunnerMissingException);
      expect(error).toHaveProperty('cause', cause);
    });

    it('WHEN NODE_PATH has a copy, as in a pnpm bin shim, THEN the copy is not used', async (): Promise<void> => {
      const args = ['--input-type=module', '-e', RESOLVE_SCRIPT, MODULE_URL, packageName, emptyDir];

      vi.stubEnv('NODE_PATH', NODE_MODULES);

      const { stdout } = await execFileAsync(process.execPath, args);

      expect(stdout).toBe('RunnerMissingException\n');
    });

    it('WHEN its own package.json is malformed THEN that error passes through', async (): Promise<void> => {
      await writeFile(join(emptyDir, 'package.json'), '{');

      expect((): string => resolveRunnerManifest(packageName, emptyDir)).toThrow('Invalid package config');
    });
  });
});
