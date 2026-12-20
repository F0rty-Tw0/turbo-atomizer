import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { readMergedVitestFiles, writeVitestBlob } from '../../../reports/test/utils/vitest-blob.spec.util.ts';
import { ATOMIZER_METADATA_STUB } from '../../../sync/test/stubs/atomizer-metadata.stub.ts';
import type { FixtureCopy } from '../../../test/common/fixture-copy.type.ts';
import { copyFixture } from '../../../test/utils/fixture-copy.spec.util.ts';
import type { MergeInput } from '../../runner/common/runner.type.ts';
import { mergeVitestReports } from './vitest-merge.process.ts';

const ENTRY = join(import.meta.dirname, '../../../vitest-merge.ts');
/** What the outer vitest run sets in this process, and a user's shell does not. */
const VITEST_ENV_NAMES = ['NODE_ENV', 'TEST', 'TURBO_ATOMIZER', 'VITEST'];
const BLOB_TIMEOUT_MS = 60_000;
const MERGE_TIMEOUT_MS = 30_000;

describe('FEATURE: vitest merge process', (): void => {
  let fixture: FixtureCopy;
  let packageDir: string;
  let blobDir: string;
  let input: MergeInput;

  beforeEach(async (): Promise<void> => {
    fixture = await copyFixture('vitest-merge');
    packageDir = join(fixture.directory, 'apps/unit');
    blobDir = await mkdtemp(join(tmpdir(), 'vitest-merge-blobs-'));
    input = { blobDir, configFile: 'vitest.config.ts', metadata: ATOMIZER_METADATA_STUB, packageDir, rootDir: packageDir };
  });

  afterEach(async (): Promise<void> => {
    vi.unstubAllEnvs();
    await fixture.dispose();
    await rm(blobDir, { force: true, recursive: true });
  });

  describe('GIVEN the blobs of 2 passing files and a config with blob, json and coverage', (): void => {
    beforeEach(async (): Promise<void> => {
      await writeVitestBlob(packageDir, 'src/a.spec.ts', join(blobDir, 'a.json'));
      await writeVitestBlob(packageDir, 'src/b.spec.ts', join(blobDir, 'b.json'));
    }, BLOB_TIMEOUT_MS);

    it(
      'WHEN they are merged THEN it exits 0 and the json report in the package holds both files',
      async (): Promise<void> => {
        await expect(mergeVitestReports(ENTRY, input)).resolves.toBe(0);
        await expect(readMergedVitestFiles(packageDir)).resolves.toStrictEqual(['src/a.spec.ts', 'src/b.spec.ts']);
        expect(existsSync(join(packageDir, 'coverage'))).toBe(false);
      },
      MERGE_TIMEOUT_MS
    );

    it(
      'WHEN they are merged THEN the globalSetup of the config does not run',
      async (): Promise<void> => {
        const setupLog = join(packageDir, 'setup.log');

        vi.stubEnv('ATOMIZER_FIXTURE_SETUP_LOG', setupLog);

        await expect(mergeVitestReports(ENTRY, input)).resolves.toBe(0);
        expect(existsSync(setupLog)).toBe(false);
      },
      MERGE_TIMEOUT_MS
    );

    it(
      'WHEN they are merged and the config leaves a timer open THEN it still exits 0',
      async (): Promise<void> => {
        vi.stubEnv('ATOMIZER_FIXTURE_HOLD', '1');

        await expect(mergeVitestReports(ENTRY, input)).resolves.toBe(0);
      },
      MERGE_TIMEOUT_MS
    );
  });

  describe('GIVEN the blobs of a passing and a failing file', (): void => {
    beforeEach(async (): Promise<void> => {
      await writeVitestBlob(packageDir, 'src/a.spec.ts', join(blobDir, 'a.json'));
      await writeVitestBlob(packageDir, 'src/c.spec.ts', join(blobDir, 'c.json'));
    }, BLOB_TIMEOUT_MS);

    it(
      'WHEN they are merged THEN it exits 1 and the report holds both files',
      async (): Promise<void> => {
        await expect(mergeVitestReports(ENTRY, input)).resolves.toBe(1);
        await expect(readMergedVitestFiles(packageDir)).resolves.toStrictEqual(['src/a.spec.ts', 'src/c.spec.ts']);
      },
      MERGE_TIMEOUT_MS
    );
  });

  describe('GIVEN only a blob without tests, as for a file that --project left out', (): void => {
    beforeEach(async (): Promise<void> => {
      await writeVitestBlob(packageDir, 'src/no-such-file.spec.ts', join(blobDir, 'left-out.json'));
    }, BLOB_TIMEOUT_MS);

    it(
      'WHEN it is merged THEN it exits 0, like the file task did',
      async (): Promise<void> => {
        expect(existsSync(join(blobDir, 'left-out.json'))).toBe(true);
        await expect(mergeVitestReports(ENTRY, input)).resolves.toBe(0);
      },
      MERGE_TIMEOUT_MS
    );
  });

  describe('GIVEN a merge script that a signal kills', (): void => {
    it(
      'WHEN it runs THEN it counts as exit 1',
      async (): Promise<void> => {
        const entry = join(fixture.directory, 'entries/killed.mjs');

        await expect(mergeVitestReports(entry, input)).resolves.toBe(1);
      },
      MERGE_TIMEOUT_MS
    );
  });

  describe('GIVEN a merge script that writes down its env', (): void => {
    it(
      'WHEN it runs and the parent has none of the vitest env THEN the script has it',
      async (): Promise<void> => {
        const entry = join(fixture.directory, 'entries/env.mjs');

        for (const name of VITEST_ENV_NAMES) vi.stubEnv(name, undefined);

        await mergeVitestReports(entry, input);

        const childEnv: unknown = JSON.parse(await readFile(join(blobDir, 'env.json'), 'utf8'));

        expect(childEnv).toHaveProperty('NODE_ENV', 'test');
        expect(childEnv).toHaveProperty('TEST', 'true');
        expect(childEnv).toHaveProperty('TURBO_ATOMIZER', '1');
        expect(childEnv).toHaveProperty('VITEST', 'true');
      },
      MERGE_TIMEOUT_MS
    );
  });

  describe('GIVEN a text file next to the blob of a passing file', (): void => {
    beforeEach(async (): Promise<void> => {
      await writeVitestBlob(packageDir, 'src/a.spec.ts', join(blobDir, 'a.json'));
      await writeFile(join(blobDir, 'notes.txt'), 'not a blob\n');
    }, BLOB_TIMEOUT_MS);

    it(
      'WHEN they are merged THEN it exits 1',
      async (): Promise<void> => {
        await expect(mergeVitestReports(ENTRY, input)).resolves.toBe(1);
      },
      MERGE_TIMEOUT_MS
    );
  });
});
