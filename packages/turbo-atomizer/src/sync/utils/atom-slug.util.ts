import { createHash } from 'node:crypto';

/** Output dir name of a spec; the hash keeps paths apart that read the same, such as `a/b.spec.ts` and `a-b.spec.ts`. */
export const toAtomSlug = (taskPath: string): string => {
  const posixPath = taskPath.replaceAll('\\', '/');
  const hash = createHash('sha1').update(posixPath).digest('hex');
  const readablePath = posixPath.replaceAll(/[/.]/g, '-');

  return `${readablePath}-${hash.slice(0, 6)}`;
};
