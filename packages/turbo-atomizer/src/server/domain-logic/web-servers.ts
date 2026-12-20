import { dirname, resolve } from 'node:path';

import type { AtomizerMetadata, WebServerFact } from '../../shared/atomizer/common/atomizer.type.ts';
import { RunnerListException } from '../../shared/runner/common/runner-list.exception.ts';
import type { Runner } from '../../shared/runner/common/runner.type.ts';
import { ServerFailedException } from '../common/server-failed.exception.ts';
import { DEFAULT_LAUNCH_OPTIONS } from '../common/server.const.ts';
import type { LaunchOptions, RunningServer, StartOutcome, WebServersStart } from '../common/server.type.ts';
import { stopServer } from '../data-access/server.process.ts';
import { probeTargetOf } from '../utils/probe-target.util.ts';
import { serverEnvOf } from '../utils/server-env.util.ts';
import { launchWebServer } from './web-server-launch.ts';

const failedStart = (message: string, logTail: string, servers: RunningServer[]): StartOutcome => {
  const outcome: StartOutcome = { ok: false, message, logTail, servers };

  return outcome;
};

const failedStartOf = (error: unknown): StartOutcome => {
  if (error instanceof ServerFailedException) return failedStart(error.details, error.logTail, []);

  if (error instanceof RunnerListException) {
    const [summary = ''] = error.message.split('\n');

    return failedStart(summary, error.stderrTail, []);
  }

  return failedStart(String(error), '', []);
};

const isUnshareable = (fact: WebServerFact): boolean => probeTargetOf(fact) === undefined;

/** Spec §7 Supervisor steps 1-2: resolve the config in the task's env and refuse servers that cannot be probed. */
const describeServers = async (packageDir: string, configFile: string, runner: Runner): Promise<AtomizerMetadata> => {
  const listing = await runner.describe(packageDir, configFile, { captureServerEnv: true, listSpecs: false });
  const { metadata } = listing;

  if (metadata === undefined) throw new ServerFailedException(`${configFile} is not wrapped in withAtomizer()`, '');

  const unshareable = metadata.webServers.find(isUnshareable);

  if (unshareable !== undefined) {
    throw new ServerFailedException(`webServer "${unshareable.command}" has neither url nor port, so it cannot be shared`, '');
  }

  return metadata;
};

const launchAll = async (metadata: AtomizerMetadata, start: WebServersStart): Promise<StartOutcome> => {
  const { configFile, log, onSpawn, packageDir } = start;
  const configPath = resolve(packageDir, configFile);
  const configDir = dirname(configPath);
  const options: LaunchOptions = { ...DEFAULT_LAUNCH_OPTIONS, onSpawn };
  const captured = metadata.serverEnv ?? {};
  const servers: RunningServer[] = [];
  const env: Record<string, string> = {};

  for (const fact of metadata.webServers) {
    const serverEnv = serverEnvOf(captured, fact.env);
    const outcome = await launchWebServer(fact, { configDir, env: serverEnv }, log, options);

    if (outcome.server !== undefined) servers.push(outcome.server);

    if (!outcome.ok) return failedStart(outcome.message, outcome.logTail, servers);

    Object.assign(env, outcome.env);
  }

  const ready: StartOutcome = { ok: true, env, servers };

  return ready;
};

/** Starts every webServer of the package in order and calls `onSpawn` with each one it spawns. The outcome lacks them when a later spawn throws. */
export const startWebServers = async (start: WebServersStart): Promise<StartOutcome> => {
  try {
    const metadata = await describeServers(start.packageDir, start.configFile, start.runner);

    return await launchAll(metadata, start);
  } catch (error) {
    return failedStartOf(error);
  }
};

const isRejected = (result: PromiseSettledResult<void>): result is PromiseRejectedResult => result.status === 'rejected';

const reasonOf = (result: PromiseRejectedResult): unknown => result.reason;

/** Waits for every stop to settle, so no server still holds its port once this returns; then rejects with every failure. */
export const stopWebServers = async (servers: RunningServer[]): Promise<void> => {
  const results = await Promise.allSettled(servers.map(stopServer));
  const rejected = results.filter(isRejected);
  const reasons = rejected.map(reasonOf);

  if (reasons.length === 0) return;

  const message = reasons.map(String).join('; ');

  throw new AggregateError(reasons, message);
};
