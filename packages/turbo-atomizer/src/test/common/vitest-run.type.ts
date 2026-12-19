import type { ChildProcess } from 'node:child_process';

export type VitestRunResult = {
  readonly code: number | null;
  /** stdout and stderr, in the order they arrived. */
  readonly output: string;
};

export type VitestRun = {
  readonly child: ChildProcess;
  readonly finished: Promise<VitestRunResult>;
};
