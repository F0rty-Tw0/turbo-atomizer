import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { findUnreadableBlobs } from './vitest-blob.store.ts';

describe('FEATURE: vitest blob store', (): void => {
  let blobDir: string;

  beforeEach(async (): Promise<void> => {
    blobDir = await mkdtemp(join(tmpdir(), 'atomizer-vitest-blobs-'));
    await writeFile(join(blobDir, 'good.json'), '[["1"],"5.1.2"]');
  });

  afterEach(async (): Promise<void> => {
    await rm(blobDir, { force: true, recursive: true });
  });

  describe('GIVEN only blobs that are JSON lists', (): void => {
    it('WHEN the unreadable ones are looked for THEN there are none', async (): Promise<void> => {
      const names = await findUnreadableBlobs(blobDir);

      expect(names).toStrictEqual([]);
    });
  });

  describe('GIVEN an empty blob, a cut-off one and one that holds an object', (): void => {
    it('WHEN the unreadable ones are looked for THEN all three are named, in order', async (): Promise<void> => {
      await writeFile(join(blobDir, 'object.json'), '{}');
      await writeFile(join(blobDir, 'empty.json'), '');
      await writeFile(join(blobDir, 'cut-off.json'), '[["1"');

      const names = await findUnreadableBlobs(blobDir);

      expect(names).toStrictEqual(['cut-off.json', 'empty.json', 'object.json']);
    });
  });
});
