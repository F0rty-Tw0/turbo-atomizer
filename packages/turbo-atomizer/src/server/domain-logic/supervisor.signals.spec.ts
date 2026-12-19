import type { ChildProcess } from 'node:child_process';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { access, mkdir, readFile } from 'node:fs/promises';
import type { Socket } from 'node:net';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ownRendezvousPath, ownRendezvousToken } from './rendezvous.ts';
import { ensureServer } from './server-lease.ts';
import type { ServerLease } from '../../shared/server/common/server-lease.type.ts';
import type { FixtureCopy } from '../../test/common/fixture-copy.type.ts';
import { copyFixture } from '../../test/utils/fixture-copy.spec.util.ts';
import type { ServerMessage } from '../common/server-protocol.type.ts';
import { connectSocket, onVerifiedMessages } from '../data-access/rendezvous-client.socket.ts';
import { freePorts, isAlive, waitUntil } from '../test/utils/static-server.spec.util.ts';
import { killSupervisor, startedPids } from '../test/utils/supervisor-cleanup.spec.util.ts';

// Windows has no signals between processes: `process.kill` ends the target at once
const IS_WINDOWS = process.platform === 'win32';
const CONFIG_FILE = 'playwright.config.ts';
const RUNNER_ARGS = ['playwright'];
const SUPERVISOR_PATH = join(import.meta.dirname, '../../supervisor.ts');
const SIGNAL_ON_SPAWN = join(import.meta.dirname, '../test/fixtures/signal-on-spawn.mjs');
const RUN_TIMEOUT_MS = 30_000;
const POLL = { interval: 50, timeout: 15_000 };
const STOP_TIMEOUT_MS = 3000;
/** Long enough for the supervisor to have handled a signal, and far shorter than the stop of a `long-stop` server. */
const SIGNAL_HANDLED_MS = 300;

describe.skipIf(IS_WINDOWS)('FEATURE: supervisor on signals', { timeout: RUN_TIMEOUT_MS }, (): void => {
  let copy: FixtureCopy;
  let supervisor: ChildProcess;

  /** Runs the supervisor for the `kind` of web servers the fixture config has. */
  const startSupervisor = (kind: string, nodeArgs: string[] = []): void => {
    vi.stubEnv('ATOMIZER_FIXTURE_SERVER', kind);

    const args = [...nodeArgs, SUPERVISOR_PATH, copy.directory, CONFIG_FILE, ...RUNNER_ARGS];

    supervisor = spawn(process.execPath, args, { cwd: copy.directory, stdio: ['ignore', 'ignore', 'inherit'] });
  };

  const untilListening = async (): Promise<void> => {
    const socketPath = ownRendezvousPath(copy.directory);

    await vi.waitFor(async (): Promise<void> => access(socketPath), POLL);
  };

  const untilSpawned = async (): Promise<void> => {
    await vi.waitFor(async (): Promise<void> => expect(await startedPids(copy.directory)).toHaveLength(1), POLL);
  };

  /** Connects like a file task and waits for the `ready` message. */
  const untilReady = async (): Promise<Socket> => {
    const socketPath = ownRendezvousPath(copy.directory);
    // The socket file exists shortly before the supervisor listens on it, so a refused connection is tried again
    const socket = await vi.waitFor(async (): Promise<Socket> => connectSocket(socketPath), POLL);
    const token = ownRendezvousToken(socketPath);

    return new Promise((resolve, reject): void => {
      const onMessage = (message: ServerMessage): void => {
        if (message.state === 'ready') resolve(socket);

        if (message.state === 'failed') reject(new Error(message.message));
      };

      onVerifiedMessages(socket, token, { onMessage, onRefused: reject });
    });
  };

  /** What a `slow-stop` server wrote: `stopping` on SIGTERM, then `stopped`, unless it was killed before that. */
  const stopLog = async (): Promise<string> => {
    return readFile(join(copy.directory, '.atomizer/stops.log'), 'utf8').catch((): string => '');
  };

  const untilStopping = async (): Promise<void> => {
    await vi.waitFor(async (): Promise<void> => expect(await stopLog()).toContain('stopping'), POLL);
  };

  const exitCodeAfter = async (signal: NodeJS.Signals): Promise<unknown> => {
    const exited = once(supervisor, 'exit');

    supervisor.kill(signal);

    const event = await exited;
    const code: unknown = event[0];

    return code;
  };

  const areStopped = async (pids: number[]): Promise<boolean> => waitUntil((): boolean => !pids.some(isAlive), STOP_TIMEOUT_MS);

  const lease = async (): Promise<ServerLease> => ensureServer(copy.directory, CONFIG_FILE, SUPERVISOR_PATH, RUNNER_ARGS);

  beforeEach(async (): Promise<void> => {
    const [first, second] = await freePorts(2);

    copy = await copyFixture('server-config');
    await mkdir(join(copy.directory, '.atomizer'));
    vi.stubEnv('ATOMIZER_FIXTURE_PORT', String(first));
    vi.stubEnv('ATOMIZER_FIXTURE_PORT2', String(second));
  });

  afterEach(async (): Promise<void> => {
    vi.unstubAllEnvs();
    await killSupervisor(copy.directory);
    await copy.dispose();
  });

  describe('GIVEN a supervisor with one web server', (): void => {
    beforeEach((): void => startSupervisor('ok'));

    it.each([
      ['SIGTERM', 143, 'while the web server is starting', untilSpawned],
      ['SIGTERM', 143, 'while the web server is shared', untilReady],
      ['SIGINT', 130, 'while the web server is shared', untilReady]
    ] as const)(
      'WHEN it gets %s (exit code %i) %s THEN the web server stops too',
      async (signal, exitCode, _when, until): Promise<void> => {
        await until();

        const code = await exitCodeAfter(signal);
        const pids = await startedPids(copy.directory);

        expect(pids).toHaveLength(1);
        await expect(areStopped(pids)).resolves.toBe(true);
        expect(code).toBe(exitCode);
      }
    );

    it('WHEN it gets SIGTERM while a file task waits for the web server THEN the next supervisor serves the task', async (): Promise<void> => {
      await untilListening();

      const waiting = lease();

      await untilSpawned();
      supervisor.kill('SIGTERM');

      const held = await waiting;
      const pids = await startedPids(copy.directory);
      const alive = pids.map(isAlive);

      held.release();
      expect(alive).toStrictEqual([false, true]);
    });
  });

  describe('GIVEN a supervisor that gets SIGTERM during the spawn of its first web server', (): void => {
    beforeEach((): void => startSupervisor('ok', ['--import', SIGNAL_ON_SPAWN]));

    it('WHEN it has exited THEN the web server is stopped', async (): Promise<void> => {
      const event = await once(supervisor, 'exit');
      const code: unknown = event[0];
      const pids = await startedPids(copy.directory);

      expect(pids).not.toHaveLength(0);
      await expect(areStopped(pids)).resolves.toBe(true);
      expect(code).toBe(143);
    });
  });

  describe('GIVEN a supervisor with a web server that takes a second to stop', (): void => {
    beforeEach((): void => startSupervisor('slow-stop'));

    it('WHEN it gets SIGTERM during the idle stop THEN the web server still stops by itself', async (): Promise<void> => {
      const task = await untilReady();

      task.destroy();
      await untilStopping();
      await exitCodeAfter('SIGTERM');

      await expect(stopLog()).resolves.toBe('stopping\nstopped\n');
    });

    it('WHEN a file task starts after SIGTERM THEN the next supervisor serves it', async (): Promise<void> => {
      await untilReady();
      supervisor.kill('SIGTERM');
      await untilStopping();

      const held = await lease();
      const pids = await startedPids(copy.directory);
      const alive = pids.map(isAlive);

      held.release();
      expect(alive).toStrictEqual([false, true]);
    });
  });

  // Longer than a file task keeps spawning supervisors while none listens
  describe('GIVEN a supervisor with a web server that takes 7 seconds to stop', (): void => {
    beforeEach((): void => startSupervisor('long-stop'));

    it('WHEN it gets SIGTERM while one file task waits and another one starts after it THEN the next supervisor serves both', async (): Promise<void> => {
      await untilListening();

      const waiting = lease();

      await untilSpawned();
      supervisor.kill('SIGTERM');
      await sleep(SIGNAL_HANDLED_MS);

      const held = await Promise.all([waiting, lease()]);
      const pids = await startedPids(copy.directory);
      const alive = pids.map(isAlive);

      held.forEach(({ release }): void => release());
      expect(alive).toStrictEqual([false, true]);
    });
  });

  describe('GIVEN a supervisor with a web server that takes a second to stop and a quick one', (): void => {
    beforeEach((): void => startSupervisor('slow-stop-and-quick'));

    it('WHEN it gets SIGTERM THEN the end of the quick one does not cut the stop of the other short', async (): Promise<void> => {
      await untilReady();
      await exitCodeAfter('SIGTERM');

      await expect(stopLog()).resolves.toBe('stopping\nstopped\n');
    });
  });
});
