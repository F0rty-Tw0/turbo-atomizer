import { join } from 'node:path';

import { getAtomizerEnv } from './config/atomizer-env.schema.ts';
import type { ExecDeps } from './exec/common/exec-deps.type.ts';
import { runExec } from './exec/domain-logic/exec.ts';
import { runnerNameOf } from './exec/utils/runner-flag.util.ts';
import { ensureServer } from './server/domain-logic/server-lease.ts';
import { getRunner } from './shared/runner/domain-logic/runner-registry.ts';
import { runnerEntriesOf } from './shared/runner/utils/runner-entries.util.ts';
import { supervisorRunnerArgs } from './shared/runner/utils/supervisor-runner-args.util.ts';
import type { ServerLease } from './shared/server/common/server-lease.type.ts';

/*
 * `turbo-atomizer/exec`, the command of every generated file task. It runs on load: `require('turbo-atomizer/exec')` starts
 * the test tool for the spec in argv and sets the exit code. Internal; `sync` writes the calls.
 */
const supervisorPath = join(__dirname, 'supervisor.js');

const setExitCode = (code: number): void => {
  process.exitCode = code;
};

const failExec = (error: unknown): void => {
  process.stderr.write(`turbo-atomizer exec: ${String(error)}\n`);
  process.exitCode = 1;
};

const startExec = async (): Promise<number> => {
  const env = getAtomizerEnv();
  const runnerName = runnerNameOf(process.argv);
  const entries = runnerEntriesOf(__dirname, 'js');
  const runner = getRunner(runnerName, entries);
  const runnerArgs = supervisorRunnerArgs(runnerName);

  const leaseServer = async (packageDir: string, configFile: string): Promise<ServerLease> => {
    return ensureServer(packageDir, configFile, supervisorPath, runnerArgs);
  };

  const deps: ExecDeps = { atomizerArgs: env.args, ensureServer: leaseServer, runner };

  return runExec(process.argv.slice(1), process.cwd(), deps);
};

startExec().then(setExitCode, failExec);
