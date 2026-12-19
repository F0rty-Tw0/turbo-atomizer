import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

import { vitestBlobSchema } from '../common/vitest-blob.schema.ts';

const isReadableBlob = async (path: string): Promise<boolean> => {
  try {
    const text = await readFile(path, 'utf8');
    const raw: unknown = JSON.parse(text);

    return vitestBlobSchema.safeParse(raw).success;
  } catch {
    return false;
  }
};

/** The names of the files in `blobDir` that cannot be a vitest blob, sorted. */
export const findUnreadableBlobs = async (blobDir: string): Promise<string[]> => {
  const names = await readdir(blobDir);
  const unreadable: string[] = [];

  for (const name of names.toSorted()) {
    const isReadable = await isReadableBlob(join(blobDir, name));

    if (!isReadable) unreadable.push(name);
  }

  return unreadable;
};
