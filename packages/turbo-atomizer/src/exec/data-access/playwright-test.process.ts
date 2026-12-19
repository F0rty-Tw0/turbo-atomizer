import { resolvePlaywrightBin } from '../../shared/playwright/data-access/playwright-bin.path.ts';
import { runForwardingChild } from '../../shared/runner/data-access/forwarding-child.process.ts';
import type { PlaywrightExit, PlaywrightTestRun } from '../common/exec.type.ts';

/** Runs `<bin> <args>` with inherited stdio and forwards SIGINT and SIGTERM to it until it exits. */
export const runPlaywrightTest = async (run: PlaywrightTestRun): Promise<PlaywrightExit> => {
  const bin = resolvePlaywrightBin(run.cwd);
  const args = [bin, ...run.args];

  return runForwardingChild(args, run.cwd, run.env);
};
