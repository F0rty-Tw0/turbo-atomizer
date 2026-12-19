import { extname } from 'node:path';

import { SUPERVISOR_SPAWN_FLAG } from './server/common/server.const.ts';
import { spawnSupervisor } from './server/data-access/supervisor.process.ts';
import { runSupervisor } from './server/domain-logic/supervisor.ts';
import { runnerNameSchema } from './shared/runner/common/runner-name.schema.ts';
import { getRunner } from './shared/runner/domain-logic/runner-registry.ts';
import { runnerEntriesOf } from './shared/runner/utils/runner-entries.util.ts';

/*
 * The detached process that starts the web servers once and shares them between file tasks. Internal; file tasks spawn it.
 */
const usage = 'Usage: supervisor [--spawn] <package dir> <config file> [<runner name>]\n';
const [entryPath, ...args] = process.argv.slice(1);
const isLauncher = args[0] === SUPERVISOR_SPAWN_FLAG;
const launcherArgs = args.slice(1);
const [packageDir, configFile, ...runnerArgs] = isLauncher ? launcherArgs : args;

if (entryPath === undefined || packageDir === undefined || configFile === undefined) {
  process.stderr.write(usage);
  process.exitCode = 2;
} else if (isLauncher) {
  // Windows: WMI started this run outside turbo's task job; the supervisor spawned from here stays outside it too
  await spawnSupervisor(entryPath, packageDir, configFile, runnerArgs);
} else {
  const runnerName = runnerNameSchema.parse(runnerArgs[0]);
  // Specs run this file from source, where the runner modules next to it are .ts too
  const extension = extname(import.meta.filename) === '.ts' ? 'ts' : 'js';
  const entries = runnerEntriesOf(import.meta.dirname, extension);
  const runner = getRunner(runnerName, entries);

  await runSupervisor(packageDir, configFile, process.stdout, runner);
}
