import type { ChildProcess } from 'node:child_process';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { access, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ownRendezvousPath, ownRendezvousToken } from './rendezvous.ts';
import type { FixtureCopy } from '../../test/common/fixture-copy.type.ts';
import { copyFixture } from '../../test/utils/fixture-copy.spec.util.ts';
import type { ServerMessage } from '../common/server-protocol.type.ts';
import { connectSocket, onVerifiedMessages } from '../data-access/rendezvous-client.socket.ts';
import { freePort, isAlive, waitUntil } from '../test/utils/static-server.spec.util.ts';
import { killSupervisor, startedPids } from '../test/utils/supervisor-cleanup.spec.util.ts';

// Windows has no signals between processes: `process.kill` ends the target at once
const IS_WINDOWS = process.platform === 'win32';
const SUPERVISOR_PATH = join(import.meta.dirname, '../../supervisor.ts');
const RUN_TIMEOUT_MS = 30_000;
const START_WAIT = { interval: 50, timeout: 15_000 };
const STOP_TIMEOUT_MS = 3000;

describe.skipIf(IS_WINDOWS)('FEATURE: supervisor on signals', { timeout: RUN_TIMEOUT_MS }, (): void => {
  let copy: FixtureCopy;
  let supervisor: ChildProcess;

  const untilSpawned = async (): Promise<void> => {
    await vi.waitFor(async (): Promise<void> => {
      const pids = await startedPids(copy.directory);

      expect(pids).toHaveLength(1);
    }, START_WAIT);
  };

  /** Connects like a file task and waits for the `ready` message. */
  const untilReady = async (): Promise<void> => {
    const socketPath = ownRendezvousPath(copy.directory);

    await vi.waitFor(async (): Promise<void> => access(socketPath), START_WAIT);

    const socket = await connectSocket(socketPath);
    const token = ownRendezvousToken(socketPath);

    return new Promise((resolve, reject): void => {
      const onMessage = (message: ServerMessage): void => {
        if (message.state === 'ready') resolve();

        if (message.state === 'failed') reject(new Error(message.message));
      };

      onVerifiedMessages(socket, token, { onMessage, onRefused: reject });
    });
  };

  beforeEach(async (): Promise<void> => {
    copy = await copyFixture('server-config');
    await mkdir(join(copy.directory, '.atomizer'));

    const port = await freePort();

    vi.stubEnv('ATOMIZER_FIXTURE_PORT', String(port));

    const args = [SUPERVISOR_PATH, copy.directory, 'playwright.config.ts', 'playwright'];

    supervisor = spawn(process.execPath, args, { cwd: copy.directory, stdio: ['ignore', 'ignore', 'inherit'] });
  });

  afterEach(async (): Promise<void> => {
    vi.unstubAllEnvs();
    await killSupervisor(copy.directory);
    await copy.dispose();
  });

  it.each([
    ['SIGTERM', 143, 'while its web server is starting', untilSpawned],
    ['SIGTERM', 143, 'while its web server is shared', untilReady],
    ['SIGINT', 130, 'while its web server is shared', untilReady]
  ] as const)(
    'WHEN it gets %s (exit code %i) %s THEN the web server stops too',
    async (signal, exitCode, _when, until): Promise<void> => {
      await until();

      const exited = once(supervisor, 'exit');

      supervisor.kill(signal);

      const event = await exited;
      const code: unknown = event[0];
      const pids = await startedPids(copy.directory);
      const areStopped = await waitUntil((): boolean => !pids.some(isAlive), STOP_TIMEOUT_MS);

      expect(pids).toHaveLength(1);
      expect(areStopped).toBe(true);
      expect(code).toBe(exitCode);
    }
  );
});
