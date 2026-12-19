import { parseExecArgv } from './exec-argv.util.ts';
import { FAIL_ON_FLAKY_FLAG } from '../../shared/atomizer/common/atomizer.const.ts';
import type { RunnerExecArgs } from '../../shared/runner/common/runner.type.ts';
import type { ExecArgs } from '../common/exec.type.ts';

export const commaReporterPathMessage = (countReporterPath: string): string => {
  return `the counting reporter path ${countReporterPath} contains a comma, which Playwright's --add-reporter splits on; install turbo-atomizer under a path without commas`;
};

export const toRunnerExecArgs = (args: ExecArgs): RunnerExecArgs => {
  const { playwrightArgs, ...commonArgs } = args;
  const failOnFlaky = playwrightArgs.includes(FAIL_ON_FLAKY_FLAG);
  const runnerArgs: RunnerExecArgs = { ...commonArgs, failOnFlaky, runnerArgs: playwrightArgs };

  return runnerArgs;
};

/** Throws when `countReporter` holds a comma, because Playwright would read it as two reporters. */
export const parsePlaywrightExecArgs = (countReporter: string, argv: string[], envArgs: string[]): RunnerExecArgs => {
  const hasComma = countReporter.includes(',');

  if (hasComma) throw new Error(commaReporterPathMessage(countReporter));

  const execArgs = parseExecArgv(argv, envArgs);

  return toRunnerExecArgs(execArgs);
};
