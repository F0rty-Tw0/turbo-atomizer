import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';

import { toStringEnv } from '../../shared/atomizer/utils/string-env.util.ts';
import type { VitestRun, VitestRunResult } from '../common/vitest-run.type.ts';

const VITEST_BIN = join(import.meta.dirname, '../../../node_modules/vitest/vitest.mjs');
const OUTER_RUN_VARIABLE = /^(?:VITEST.*|TEST|NODE_ENV|TURBO_ATOMIZER.*)$/;

const isOwnVariable = ([name]: [string, string]): boolean => !OUTER_RUN_VARIABLE.test(name);

/** `node <args>` in `packageDir`. Drops what the outer vitest run sets from its own env, then adds `env`. */
export const startNode = (packageDir: string, args: string[], env: Record<string, string>): VitestRun => {
  const ownEntries = Object.entries(toStringEnv(process.env)).filter(isOwnVariable);
  const ownEnv = Object.fromEntries(ownEntries);
  const childEnv = { ...ownEnv, ...env };
  const child = spawn(process.execPath, args, { cwd: packageDir, env: childEnv, stdio: ['ignore', 'pipe', 'pipe'] });
  const chunks: Buffer[] = [];

  const finish = async (): Promise<VitestRunResult> => {
    await once(child, 'close');

    const output = Buffer.concat(chunks).toString('utf8');
    const result: VitestRunResult = { code: child.exitCode, output };

    return result;
  };

  child.stdout.on('data', (chunk: Buffer): number => chunks.push(chunk));
  child.stderr.on('data', (chunk: Buffer): number => chunks.push(chunk));

  const run: VitestRun = { child, finished: finish() };

  return run;
};

/** Real vitest in `packageDir`, started with `startNode`. */
export const startVitest = (packageDir: string, args: string[], env: Record<string, string>): VitestRun => {
  return startNode(packageDir, [VITEST_BIN, ...args], env);
};
