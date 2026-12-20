import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';

import { DEFAULT_GRACEFUL_SHUTDOWN, EXIT_TASKKILL_TIMEOUT_MS } from '../common/server.const.ts';
import type { RunningServer, ServerChild } from '../common/server.type.ts';
import { takeOverTermination } from './termination.process.ts';

const isWindows = process.platform === 'win32';

const hasExited = (child: ServerChild): boolean => child.exitCode !== null || child.signalCode !== null;

const signalGroup = (pid: number, signal: NodeJS.Signals): void => {
  try {
    process.kill(-pid, signal);
  } catch {
    // ESRCH: the whole group is already gone
  }
};

const taskkillArgs = (pid: number): string[] => ['/pid', String(pid), '/T', '/F'];

const killWindowsTree = async (pid: number): Promise<void> => {
  const taskkill = spawn('taskkill', taskkillArgs(pid), { stdio: 'ignore', windowsHide: true });

  await once(taskkill, 'close');
};

/** Spawns `command` through the shell with exactly `env`; on POSIX it leads its own process group so the tree can be killed. */
export const spawnServer = (command: string, cwd: string, env: Record<string, string>): ServerChild => {
  return spawn(command, { cwd, detached: !isWindows, env, shell: true, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
};

const stops = new WeakMap<RunningServer, Promise<void>>();

const endServer = async (server: RunningServer): Promise<void> => {
  const { child, fact } = server;
  const pid = child.pid;

  if (pid === undefined) return;

  const exited = hasExited(child);

  if (isWindows) {
    // Windows can have given the pid of an exited server to another process
    if (exited) return;

    return killWindowsTree(pid);
  }

  const shutdown = fact.gracefulShutdown ?? DEFAULT_GRACEFUL_SHUTDOWN;

  if (!exited) {
    const closed = once(child, 'close');
    // unref: once the server has closed, a pending timeout must not keep the supervisor process alive
    const timedOut = sleep(shutdown.timeout, undefined, { ref: false });

    signalGroup(pid, shutdown.signal);
    await Promise.race([closed, timedOut]);
  }

  signalGroup(pid, 'SIGKILL');
};

/**
 * POSIX: `gracefulShutdown.signal` to the group, up to `gracefulShutdown.timeout` for it to close, then SIGKILL.
 * Windows: `taskkill /T /F`, unless it has exited. A later call waits for the stop that is running: a second one would
 * find the shell gone and SIGKILL the server while it is still shutting down.
 */
export const stopServer = async (server: RunningServer): Promise<void> => {
  const stop = stops.get(server) ?? endServer(server);

  stops.set(server, stop);

  return stop;
};

/** Has no `await`, so it also works while the process exits. Never throws: `spawnSync` returns its failure instead. */
const killServerNow = ({ child }: RunningServer): void => {
  const pid = child.pid;

  if (pid === undefined) return;

  if (!isWindows) {
    // Also when the shell that leads the group has exited: what it started can still run
    signalGroup(pid, 'SIGKILL');

    return;
  }

  const exited = hasExited(child);

  if (!exited) spawnSync('taskkill', taskkillArgs(pid), { stdio: 'ignore', timeout: EXIT_TASKKILL_TIMEOUT_MS, windowsHide: true });
};

/** Until the returned function is called, an exit of this process kills the server at once, without `gracefulShutdown`. */
export const killOnExit = (server: RunningServer): (() => void) => {
  const onExit = (): void => killServerNow(server);

  process.on('exit', onExit);

  return (): void => void process.removeListener('exit', onExit);
};

/**
 * Until the returned function is called, this process does not end without the server: SIGINT and SIGTERM stop it first, and
 * any other exit kills it. Call it once per server right after the spawn, so a server spawned while a signal is stopping the
 * others is stopped too. Only a takeover from before the spawn also covers a signal that arrives during it.
 */
export const stopWithProcess = (server: RunningServer): (() => void) => {
  const restoreSignals = takeOverTermination(async (): Promise<void> => stopServer(server));
  const restoreExit = killOnExit(server);

  return (): void => {
    restoreSignals();
    restoreExit();
  };
};
