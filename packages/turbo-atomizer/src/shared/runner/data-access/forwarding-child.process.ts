import { spawn } from 'node:child_process';

import type { ChildExit } from '../common/child-exit.type.ts';

const FORWARDED_SIGNALS: NodeJS.Signals[] = ['SIGINT', 'SIGTERM'];

/** Runs `node <args>` with inherited stdio and forwards SIGINT and SIGTERM to it until it exits. */
export const runForwardingChild = async (args: string[], cwd: string, env: NodeJS.ProcessEnv): Promise<ChildExit> => {
  return new Promise((resolve, reject): void => {
    const child = spawn(process.execPath, args, { cwd, env, stdio: 'inherit' });

    const forward = (signal: NodeJS.Signals): void => {
      child.kill(signal);
    };

    const stopForwarding = (): void => {
      for (const signal of FORWARDED_SIGNALS) process.off(signal, forward);
    };

    const settle = (code: number | null, signal: NodeJS.Signals | null): void => {
      const exit: ChildExit = { code, signal };

      stopForwarding();
      resolve(exit);
    };

    const fail = (error: Error): void => {
      stopForwarding();
      reject(error);
    };

    for (const signal of FORWARDED_SIGNALS) process.on(signal, forward);

    child.on('error', fail);
    child.on('close', settle);
  });
};
