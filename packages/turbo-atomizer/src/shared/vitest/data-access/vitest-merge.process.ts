import { spawn } from 'node:child_process';

import type { MergeInput } from '../../runner/common/runner.type.ts';
import type { VitestMergeInput } from '../common/vitest-run.type.ts';
import { toVitestEnv } from '../utils/vitest-env.util.ts';

/**
 * Merges the blobs in `blobDir` in the `vitest-merge` script, started in the test package with inherited stdio.
 * Returns the exit code; a death by signal counts as 1.
 */
export const mergeVitestReports = async (entry: string, input: MergeInput): Promise<number> => {
  const { blobDir, configFile, packageDir } = input;
  const childInput: VitestMergeInput = { blobDir, configFile, packageDir };
  const args = [entry, JSON.stringify(childInput)];
  const env = toVitestEnv(process.env);

  return new Promise((resolve, reject): void => {
    const child = spawn(process.execPath, args, { cwd: packageDir, env, stdio: 'inherit' });

    child.on('error', reject);
    child.on('close', (code: number | null): void => resolve(code ?? 1));
  });
};
