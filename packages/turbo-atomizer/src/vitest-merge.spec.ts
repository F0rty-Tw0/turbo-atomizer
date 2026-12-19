import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { writeVitestBlob } from './reports/test/utils/vitest-blob.spec.util.ts';
import type { VitestMergeInput } from './shared/vitest/common/vitest-run.type.ts';
import type { FixtureCopy } from './test/common/fixture-copy.type.ts';
import type { VitestRunResult } from './test/common/vitest-run.type.ts';
import { copyFixture } from './test/utils/fixture-copy.spec.util.ts';
import { startNode } from './test/utils/vitest-run.spec.util.ts';

const ENTRY = join(import.meta.dirname, 'vitest-merge.ts');
const MERGE_TIMEOUT_MS = 60_000;

describe('FEATURE: vitest merge script', { timeout: MERGE_TIMEOUT_MS }, (): void => {
  let blobDir: string;
  let fixture: FixtureCopy;
  let packageDir: string;

  const runMerge = async (env: Record<string, string>): Promise<VitestRunResult> => {
    const input: VitestMergeInput = { blobDir, configFile: 'vitest.config.ts', packageDir };

    return startNode(packageDir, [ENTRY, JSON.stringify(input)], env).finished;
  };

  beforeEach(async (): Promise<void> => {
    fixture = await copyFixture('vitest-merge');
    packageDir = join(fixture.directory, 'apps/unit');
    blobDir = join(fixture.directory, 'blobs');

    await mkdir(blobDir);
  });

  afterEach(async (): Promise<void> => {
    await fixture.dispose();
  });

  describe('GIVEN the blob of a passing test that left a rejected promise, and no reporter that prints', (): void => {
    beforeEach(async (): Promise<void> => {
      await writeVitestBlob(packageDir, 'src/unhandled.spec.ts', join(blobDir, 'unhandled.json'));
    }, MERGE_TIMEOUT_MS);

    it('WHEN it is merged THEN it exits 1 and prints the unhandled error', async (): Promise<void> => {
      const { code, output } = await runMerge({});

      expect(code).toBe(1);
      expect(output).toContain('turbo-atomizer: the merge fails on an unhandled error: boom unhandled\n');
    });

    it('WHEN the config ignores unhandled errors THEN it exits 0 and prints none', async (): Promise<void> => {
      const { code, output } = await runMerge({ ['ATOMIZER_FIXTURE_IGNORE_ERRORS']: '1' });

      expect(code).toBe(0);
      expect(output).not.toContain('unhandled error');
    });
  });

  describe('GIVEN a whole blob and one that was cut off', (): void => {
    it('WHEN they are merged THEN it exits 1, prints the parse error and names only the cut-off blob', async (): Promise<void> => {
      await writeVitestBlob(packageDir, 'src/a.spec.ts', join(blobDir, 'whole.json'));
      await writeFile(join(blobDir, 'cut-off.json'), '[["1","2"');

      const { code, output } = await runMerge({});

      expect(code).toBe(1);
      expect(output).toMatch(/JSON.*\nturbo-atomizer: cannot read the blob cut-off\.json\n/);
      expect(output).not.toContain('whole.json');
    });
  });
});
