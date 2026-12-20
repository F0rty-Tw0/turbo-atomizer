import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { FixtureCopy } from '../../test/common/fixture-copy.type.ts';
import { copyFixture } from '../../test/utils/fixture-copy.spec.util.ts';
import { doctorDepsMock } from '../test/mocks/doctor.mock.ts';
import { doctorPackage } from './doctor.ts';

const RUN_TIMEOUT_MS = 60_000;

/** vitest 3 and 4 take other arguments, so the call of the list script fails inside them. */
const OLD_VITEST_NODE = `exports.createVitest = async () => { throw new TypeError("Cannot read properties of undefined (reading 'root')"); };\n`;

const OLD_VITEST_FILES = { 'config.js': 'exports.configDefaults = {};\n', 'node.js': OLD_VITEST_NODE };

describe('FEATURE: doctor a package whose config cannot be listed', (): void => {
  let copy: FixtureCopy;
  let packageDir: string;

  const installOldVitest = async (version: string): Promise<void> => {
    const vitestDir = join(packageDir, 'node_modules/vitest');
    const manifest = JSON.stringify({ name: 'vitest', version });

    await mkdir(vitestDir, { recursive: true });
    await writeFile(join(vitestDir, 'package.json'), manifest);

    for (const [name, text] of Object.entries(OLD_VITEST_FILES)) await writeFile(join(vitestDir, name), text);
  };

  beforeEach(async (): Promise<void> => {
    copy = await copyFixture('vitest');
    packageDir = join(copy.directory, 'apps/unit');
  });

  afterEach(async (): Promise<void> => {
    await copy.dispose();
  });

  it(
    'GIVEN a vitest below the minimum that fails on the list script WHEN doctor runs THEN the version is the finding',
    async (): Promise<void> => {
      await installOldVitest('3.2.4');

      const findings = await doctorPackage(packageDir, doctorDepsMock());

      expect(findings).toStrictEqual([
        { level: 'error', code: 'peer-version', message: 'vitest 3.2.4 is below the minimum 5.1.2; upgrade vitest.' }
      ]);
    },
    RUN_TIMEOUT_MS
  );

  it(
    'GIVEN an untested vitest that fails on the list script WHEN doctor runs THEN that failure is the error',
    async (): Promise<void> => {
      await installOldVitest('6.0.0');

      const running = doctorPackage(packageDir, doctorDepsMock());

      await expect(running).rejects.toThrow("Cannot read properties of undefined (reading 'root')");
    },
    RUN_TIMEOUT_MS
  );

  it(
    'GIVEN a vitest below the minimum in a package without a name WHEN doctor runs THEN the missing name is the error',
    async (): Promise<void> => {
      await installOldVitest('3.2.4');
      await writeFile(join(packageDir, 'package.json'), '{ "private": true }\n');

      const running = doctorPackage(packageDir, doctorDepsMock());

      await expect(running).rejects.toThrow('has no name');
    },
    RUN_TIMEOUT_MS
  );
});
