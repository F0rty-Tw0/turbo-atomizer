import { Writable } from 'node:stream';

import { launchWebServer } from './web-server-launch.ts';
import { stopWebServers } from './web-servers.ts';
import { errorMessageOf } from '../../shared/atomizer/utils/error-message.util.ts';
import { toStringEnv } from '../../shared/atomizer/utils/string-env.util.ts';
import type { VitestServerFact } from '../../shared/vitest/common/vitest-provided.type.ts';
import { ServerFailedException } from '../common/server-failed.exception.ts';
import type { LaunchOptions, RunningServer } from '../common/server.type.ts';
import { killOnExit, stopServer } from '../data-access/server.process.ts';
import { takeOverTermination } from '../data-access/termination.process.ts';
import { serverEnvOf } from '../utils/server-env.util.ts';

/** A plain run does not print server output; a failed launch brings the tail of it along. */
const dropOutput = (): Writable => new Writable({ write: (_chunk, _encoding, done): void => done() });

const nothingToStop = async (): Promise<void> => Promise.resolve();

/** Launches in order, each server after the one before it is ready, and calls `onSpawn` with each one as soon as it is spawned. */
const launchAll = async (
  facts: VitestServerFact[],
  configDir: string,
  onSpawn: (server: RunningServer) => void
): Promise<Record<string, string>> => {
  const processEnv = toStringEnv(process.env);
  const log = dropOutput();
  const captured: Record<string, string> = {};

  for (const fact of facts) {
    const env = serverEnvOf(processEnv, fact.env);
    const options: LaunchOptions = {
      allowUnprobed: true,
      onSpawn,
      reuseExisting: fact.reuseExistingServer ?? false
    };
    const outcome = await launchWebServer(fact, { configDir, env }, log, options);

    if (!outcome.ok) throw new ServerFailedException(outcome.message, outcome.logTail);

    Object.assign(captured, outcome.env);
  }

  return captured;
};

const toServerFailure = (error: unknown): ServerFailedException => {
  if (error instanceof ServerFailedException) return error;

  return new ServerFailedException(errorMessageOf(error), '');
};

/**
 * Starts the web servers of a vitest run outside turbo and puts the values their `wait` patterns captured into `process.env`.
 * From here until the teardown is done, SIGINT and SIGTERM stop them before the process ends, and any other exit kills them:
 * vitest exits by itself when the teardown takes longer than `teardownTimeout`. Returns the teardown. A failed start stops what
 * it started, then throws.
 */
export const startPlainServers = async (facts: VitestServerFact[], configDir: string): Promise<() => Promise<void>> => {
  const servers: RunningServer[] = [];
  // Before the first spawn, so that no other listener can end the process while a server is being spawned
  const restores = [takeOverTermination(nothingToStop)];

  // One takeover per server: a server spawned while a signal is stopping the others is then stopped too
  const onSpawn = (server: RunningServer): void => {
    const restore = takeOverTermination(async (): Promise<void> => stopServer(server));

    restores.push(restore, killOnExit(server));
    servers.push(server);
  };

  const teardown = async (): Promise<void> => {
    try {
      await stopWebServers(servers);
    } finally {
      restores.forEach((restore): void => restore());
    }
  };

  try {
    const captured = await launchAll(facts, configDir, onSpawn);

    Object.assign(process.env, captured);

    return teardown;
  } catch (error) {
    // The failed start is what the user has to fix, so a failed stop must not replace it.
    await Promise.allSettled([teardown()]);

    throw toServerFailure(error);
  }
};
