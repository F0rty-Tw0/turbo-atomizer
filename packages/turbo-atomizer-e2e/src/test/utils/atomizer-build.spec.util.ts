import type { Stats } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { join, sep } from 'node:path';

const ATOMIZER_SRC = join(import.meta.dirname, '..', '..', '..', '..', 'turbo-atomizer', 'src');

/** Set by turbo in every task it runs; `turbo run e2e` builds the package first (`dependsOn`), so only a direct vitest run needs the check. */
const TURBO_TASK_ENV = 'TURBO_HASH';

const RUN_HINT = 'run the suite with `turbo run e2e`, which builds first';

const noStats = (): null => null;

/** Mirrors the turbo `build` inputs (`turbo.json`): specs and `test/` folders never reach `dist`. */
const isBuildInput = (path: string): boolean => {
  const isInTestFolder = path.split(sep).includes('test');

  return !path.endsWith('.spec.ts') && !isInTestFolder;
};

const staleInputs = async (builtMs: number): Promise<string[]> => {
  const paths = await readdir(ATOMIZER_SRC, { recursive: true });
  const stale: string[] = [];

  for (const path of paths.filter(isBuildInput)) {
    const stats = await stat(join(ATOMIZER_SRC, path));
    const isFile = stats.isFile();
    const isStale = isFile && stats.mtimeMs > builtMs;

    if (isStale) stale.push(path);
  }

  return stale;
};

/** Throws when `distDir` is missing or older than a build input under `packages/turbo-atomizer/src`, since `npm pack` would ship that stale build. */
export const assertFreshAtomizerBuild = async (distDir: string): Promise<void> => {
  if (process.env[TURBO_TASK_ENV] !== undefined) return;

  const built: Stats | null = await stat(join(distDir, 'package.json')).catch(noStats);

  if (built === null) throw new Error(`no build at ${distDir}; ${RUN_HINT}`);

  const stale = await staleInputs(built.mtimeMs);

  if (stale.length === 0) return;

  throw new Error(`${distDir} is older than ${stale.join(', ')}; ${RUN_HINT}`);
};
