import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { SpecListing } from '../../playwright/common/spec-listing.type.ts';
import { toStderrTail } from '../../playwright/utils/playwright-list-mapper.util.ts';
import type { DescribeOptions } from '../../runner/common/runner.type.ts';
import { VitestListException } from '../common/vitest-list.exception.ts';
import { vitestListResultSchema } from '../common/vitest-list.schema.ts';
import type { VitestListInput } from '../common/vitest-list.type.ts';
import { toVitestEnv } from '../utils/vitest-env.util.ts';

const runList = async (entry: string, packageDir: string, input: VitestListInput): Promise<string> => {
  return new Promise((resolve, reject): void => {
    const args = [entry, JSON.stringify(input)];
    const env = toVitestEnv(process.env);
    const child = spawn(process.execPath, args, { cwd: packageDir, env, stdio: ['ignore', 'ignore', 'pipe'] });
    const chunks: Buffer[] = [];

    const settle = (code: number | null): void => {
      const stderr = Buffer.concat(chunks).toString('utf8');
      const stderrTail = toStderrTail(stderr);

      if (code === 0) return void resolve(stderrTail);

      reject(new VitestListException(`${input.configFile} in ${packageDir}, exit code ${String(code)}`, stderrTail));
    };

    child.stderr.on('data', (chunk: Buffer): number => chunks.push(chunk));
    child.on('error', reject);
    child.on('close', settle);
  });
};

const readResult = async (packageDir: string, input: VitestListInput, stderrTail: string): Promise<SpecListing> => {
  const hasResult = existsSync(input.resultFile);

  if (!hasResult) {
    const details = `${input.configFile} in ${packageDir} left no result; a config must not end the process`;

    throw new VitestListException(details, stderrTail);
  }

  const text = await readFile(input.resultFile, 'utf8');
  const raw: unknown = JSON.parse(text);
  const parsed = vitestListResultSchema.safeParse(raw);

  if (!parsed.success) {
    const details = `${input.configFile} in ${packageDir}, unreadable result: ${parsed.error.message}`;

    throw new VitestListException(details, stderrTail, { cause: parsed.error });
  }

  return parsed.data;
};

/**
 * Runs the `vitest-list` script in `packageDir`, where vitest resolves the config and lists the spec files. No test runs.
 * The result goes to a temp file, not stdout, so a config that prints cannot corrupt it.
 */
export const listVitestSpecs = async (
  entry: string,
  packageDir: string,
  configFile: string,
  options: DescribeOptions
): Promise<SpecListing> => {
  const tempDir = await mkdtemp(join(tmpdir(), 'turbo-atomizer-list-'));
  const { captureServerEnv, listSpecs } = options;
  const input: VitestListInput = { captureServerEnv, configFile, listSpecs, resultFile: join(tempDir, 'result.json') };

  try {
    const stderrTail = await runList(entry, packageDir, input);

    return await readResult(packageDir, input, stderrTail);
  } finally {
    await rm(tempDir, { force: true, recursive: true });
  }
};
