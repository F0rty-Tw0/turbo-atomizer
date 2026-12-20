import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { RunnerEntries } from '../../shared/runner/common/runner.type.ts';
import { createVitestRunner } from '../../shared/runner/domain-logic/vitest-runner.ts';
import { runnerEntriesOf } from '../../shared/runner/utils/runner-entries.util.ts';
import { toAtomSlug } from '../../sync/utils/atom-slug.util.ts';
import type { FixtureCopy } from '../../test/common/fixture-copy.type.ts';
import { copyFixture } from '../../test/utils/fixture-copy.spec.util.ts';
import { readMergedVitestFiles, writeVitestBlob } from '../test/utils/vitest-blob.spec.util.ts';
import { mergeReports } from './merge-reports.ts';

const MERGE_TIMEOUT_MS = 120_000;
const entries = runnerEntriesOf(join(import.meta.dirname, '../..'), 'ts');
const { blobFile } = createVitestRunner(entries);

describe('FEATURE: merge reports of a vitest package', (): void => {
  let fixture: FixtureCopy;
  let packageDir: string;
  let noMergeEntries: RunnerEntries;
  let stderr: string;

  const slugDirOf = (taskPath: string): string => join(packageDir, '.atomizer', toAtomSlug(taskPath));

  const writeBlobs = async (taskPaths: string[]): Promise<void> => {
    for (const taskPath of taskPaths) await writeVitestBlob(packageDir, taskPath, join(slugDirOf(taskPath), blobFile));
  };

  /** What exec leaves when a file task crashes before vitest writes its blob. */
  const writeEmptySlugDir = async (taskPath: string): Promise<void> => {
    await mkdir(slugDirOf(taskPath), { recursive: true });
  };

  beforeEach(async (): Promise<void> => {
    fixture = await copyFixture('vitest-merge');
    packageDir = join(fixture.directory, 'apps/unit');
    noMergeEntries = { ...entries, vitestMerge: join(packageDir, 'does-not-exist.ts') };
    stderr = '';
    vi.spyOn(process.stderr, 'write').mockImplementation((chunk): boolean => {
      stderr += String(chunk);

      return true;
    });
  });

  afterEach(async (): Promise<void> => {
    vi.restoreAllMocks();
    await fixture.dispose();
  });

  describe('GIVEN blobs for 2 of the 3 file tasks', (): void => {
    it(
      'WHEN the reports are merged THEN it exits 0 and warns about the count',
      async (): Promise<void> => {
        await writeBlobs(['src/a.spec.ts', 'src/b.spec.ts']);

        const exitCode = await mergeReports(packageDir, entries);
        const files = await readMergedVitestFiles(packageDir);

        expect(exitCode).toBe(0);
        expect(files).toStrictEqual(['src/a.spec.ts', 'src/b.spec.ts']);
        expect(stderr).toContain('2 of 3');
      },
      MERGE_TIMEOUT_MS
    );
  });

  describe('GIVEN blobs for all file tasks, one of them failed', (): void => {
    it(
      'WHEN the reports are merged THEN it exits 1 and the report holds all 3 files',
      async (): Promise<void> => {
        await writeBlobs(['src/a.spec.ts', 'src/b.spec.ts', 'src/c.spec.ts']);

        const exitCode = await mergeReports(packageDir, entries);
        const files = await readMergedVitestFiles(packageDir);

        expect(exitCode).toBe(1);
        expect(files).toStrictEqual(['src/a.spec.ts', 'src/b.spec.ts', 'src/c.spec.ts']);
      },
      MERGE_TIMEOUT_MS
    );
  });

  describe('GIVEN blobs for 2 file tasks and a third that ran without a blob', (): void => {
    it(
      'WHEN the reports are merged THEN it exits 1, names the third and still merges the other 2',
      async (): Promise<void> => {
        await writeBlobs(['src/a.spec.ts', 'src/b.spec.ts']);
        await writeEmptySlugDir('src/c.spec.ts');

        const exitCode = await mergeReports(packageDir, entries);
        const files = await readMergedVitestFiles(packageDir);

        expect(exitCode).toBe(1);
        expect(stderr).toContain(toAtomSlug('src/c.spec.ts'));
        expect(files).toStrictEqual(['src/a.spec.ts', 'src/b.spec.ts']);
      },
      MERGE_TIMEOUT_MS
    );
  });

  describe('GIVEN no file task that ran', (): void => {
    it(
      'WHEN the reports are merged THEN it exits 0 without starting a merge',
      async (): Promise<void> => {
        const exitCode = await mergeReports(packageDir, noMergeEntries);

        expect(exitCode).toBe(0);
        expect(stderr).toContain('0 of 3');
        expect(existsSync(join(packageDir, 'reports'))).toBe(false);
      },
      MERGE_TIMEOUT_MS
    );
  });

  describe('GIVEN only a file task that ran without a blob', (): void => {
    it(
      'WHEN the reports are merged THEN it exits 1 and names it, without starting a merge',
      async (): Promise<void> => {
        await writeEmptySlugDir('src/a.spec.ts');

        const exitCode = await mergeReports(packageDir, noMergeEntries);

        expect(exitCode).toBe(1);
        expect(stderr).toContain(toAtomSlug('src/a.spec.ts'));
        expect(existsSync(join(packageDir, 'reports'))).toBe(false);
      },
      MERGE_TIMEOUT_MS
    );
  });
});
