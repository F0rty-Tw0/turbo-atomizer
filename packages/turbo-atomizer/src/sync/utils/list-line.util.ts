import { posix } from 'node:path';

/** A spec path relative to `rootDir`, with forward slashes on every OS. */
export const toListLine = (absSpec: string, rootDir: string): string => {
  const posixSpec = absSpec.replaceAll('\\', '/');
  const posixRootDir = rootDir.replaceAll('\\', '/');

  return posix.relative(posixRootDir, posixSpec);
};
