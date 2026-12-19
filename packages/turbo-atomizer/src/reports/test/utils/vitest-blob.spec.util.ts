import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';

import { z } from 'zod';

const require = createRequire(import.meta.url);

const testResultSchema = z.looseObject({ name: z.string() });

const mergedReportSchema = z.looseObject({ testResults: z.array(testResultSchema) });

/** Runs one spec file in real vitest with the blob reporter only, coverage off; writes `blobPath` and returns the exit code. */
export const writeVitestBlob = async (packageDir: string, taskPath: string, blobPath: string): Promise<number> => {
  const vitestDir = dirname(require.resolve('vitest/package.json'));
  const bin = join(vitestDir, 'vitest.mjs');
  const args = [bin, 'run', taskPath, '--reporter=blob', `--outputFile.blob=${blobPath}`, '--coverage.enabled=false'];

  return new Promise((resolve, reject): void => {
    const child = spawn(process.execPath, args, { cwd: packageDir, stdio: 'ignore' });

    child.on('error', reject);
    child.on('close', (code: number | null): void => resolve(code ?? 1));
  });
};

/** Package-relative spec paths in `reports/merged.json`, sorted, with `/`. */
export const readMergedVitestFiles = async (packageDir: string): Promise<string[]> => {
  const text = await readFile(join(packageDir, 'reports/merged.json'), 'utf8');
  const report = mergedReportSchema.parse(JSON.parse(text));
  const files = report.testResults.map((result): string => relative(packageDir, result.name).replaceAll('\\', '/'));

  return files.toSorted();
};
