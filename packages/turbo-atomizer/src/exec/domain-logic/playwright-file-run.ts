import { constants } from 'node:os';

import type { FileRun } from '../../shared/runner/common/runner.type.ts';
import type { PlaywrightTestRun } from '../common/exec.type.ts';
import { readCountFile } from '../data-access/count-file.store.ts';
import { runPlaywrightTest } from '../data-access/playwright-test.process.ts';
import { writeTestList } from '../data-access/slug-dir.store.ts';
import { toExitCode } from '../utils/exit-code.util.ts';
import { toPlaywrightTestArgs, toPlaywrightTestEnv } from '../utils/playwright-test-run.util.ts';
import { zeroTestVerdict } from '../utils/zero-test-guard.util.ts';
import { failExec } from './exec-failure.ts';

const runPlaywright = async (countReporter: string, run: FileRun): Promise<number> => {
  await writeTestList(run.paths, run.args.listLine);

  const args = toPlaywrightTestArgs(run.args, run.paths, countReporter);
  const env = toPlaywrightTestEnv(process.env, run.leaseEnv, run.paths);
  const testRun: PlaywrightTestRun = { args, cwd: run.packageDir, env };
  const exit = await runPlaywrightTest(testRun);

  return toExitCode(exit.code, exit.signal, constants.signals);
};

const guardZeroTests = async (run: FileRun): Promise<number> => {
  const count = await readCountFile(run.paths.count);
  const verdict = zeroTestVerdict(count, run.args.hasFilter);

  if (verdict === 'missing') return failExec(`the counting reporter wrote no count file at ${run.paths.count}`);

  if (verdict === 'empty') return failExec(`no tests selected for ${run.args.taskPath}; run turbo-atomizer sync`);

  return 0;
};

/** Runs one spec file with Playwright and returns the exit code; a passing run that selected no tests fails. */
export const runPlaywrightFile = async (countReporter: string, run: FileRun): Promise<number> => {
  const exitCode = await runPlaywright(countReporter, run);

  if (exitCode !== 0) return exitCode;

  return guardZeroTests(run);
};
