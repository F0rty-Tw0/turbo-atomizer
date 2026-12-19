import { constants } from 'node:os';

import { toExitCode } from '../../../exec/utils/exit-code.util.ts';
import type { FileRun } from '../../runner/common/runner.type.ts';
import { runForwardingChild } from '../../runner/data-access/forwarding-child.process.ts';
import type { VitestRunInput } from '../common/vitest-run.type.ts';
import { toVitestEnv } from '../utils/vitest-env.util.ts';

/** Runs one spec file in the `vitest-run` script, started in the test package, and returns the exit code. */
export const runVitestFile = async (entry: string, run: FileRun): Promise<number> => {
  const { blob, html, json, junit } = run.paths;
  const paths = { blob, html, json, junit };
  const input: VitestRunInput = {
    addReporters: run.args.forwardedReporters,
    configFile: run.configFile,
    failOnFlaky: run.args.failOnFlaky,
    paths,
    runnerArgs: run.args.runnerArgs,
    taskPath: run.args.taskPath
  };
  const env = toVitestEnv(process.env, run.leaseEnv);
  const exit = await runForwardingChild([entry, JSON.stringify(input)], run.packageDir, env);

  return toExitCode(exit.code, exit.signal, constants.signals);
};
