import { once } from 'node:events';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import type { Server, Socket } from 'node:net';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { PassThrough } from 'node:stream';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PLAYWRIGHT_RUNNER_STUB } from '../../shared/runner/test/stubs/runner.stub.ts';
import type { FixtureCopy } from '../../test/common/fixture-copy.type.ts';
import { copyFixture } from '../../test/utils/fixture-copy.spec.util.ts';
import type { ServerMessage } from '../common/server-protocol.type.ts';
import { connectSocket, onVerifiedMessages } from '../data-access/rendezvous-client.socket.ts';
import { freePort, isAlive, waitUntil } from '../test/utils/static-server.spec.util.ts';
import { startedPids } from '../test/utils/supervisor-cleanup.spec.util.ts';
import { lockPathOf } from '../utils/rendezvous-path.util.ts';
import { ownRendezvousPath, ownRendezvousToken } from './rendezvous.ts';
import { runSupervisor } from './supervisor.ts';

const RUN_TIMEOUT_MS = 30_000;
const LISTEN_WAIT_MS = 10_000;
const STOP_TIMEOUT_MS = 3000;
const PREVIOUS_LOG = 'previous run\n';

const endConnection = (socket: Socket): void => {
  socket.end();
};

const exists = async (path: string): Promise<boolean> => {
  return access(path).then(
    (): boolean => true,
    (): boolean => false
  );
};

const connectWhenListening = async (socketPath: string): Promise<Socket> => {
  const listening = { timeout: LISTEN_WAIT_MS, interval: 50 };

  await vi.waitFor(async (): Promise<void> => access(socketPath), listening);

  return connectSocket(socketPath);
};

const readyMessage = async (socket: Socket, token: string): Promise<ServerMessage> => {
  return new Promise((resolve, reject): void => {
    const onMessage = (message: ServerMessage): void => {
      if (message.state !== 'starting') resolve(message);
    };

    onVerifiedMessages(socket, token, { onMessage, onRefused: reject });
  });
};

describe('FEATURE: supervisor', (): void => {
  let copy: FixtureCopy;
  let socketPath: string;

  beforeEach(async (): Promise<void> => {
    copy = await copyFixture('server-config');
    await mkdir(join(copy.directory, '.atomizer'));
    socketPath = ownRendezvousPath(copy.directory);
    await mkdir(dirname(socketPath), { recursive: true, mode: 0o700 });

    const port = await freePort();

    vi.stubEnv('ATOMIZER_FIXTURE_PORT', String(port));
  });

  afterEach(async (): Promise<void> => {
    vi.unstubAllEnvs();
    await copy.dispose();
  });

  describe('GIVEN another live listener on the rendezvous', (): void => {
    let live: Server;

    beforeEach(async (): Promise<void> => {
      live = createServer(endConnection);
      live.listen(socketPath);
      await once(live, 'listening');
    });

    afterEach(async (): Promise<void> => {
      live.close();
      await once(live, 'close');
    });

    it('WHEN the supervisor runs THEN it exits at once and never unlinks the live socket', async (): Promise<void> => {
      await runSupervisor(copy.directory, 'playwright.config.ts', new PassThrough(), PLAYWRIGHT_RUNNER_STUB);

      await expect(exists(socketPath)).resolves.toBe(true);
      await expect(exists(lockPathOf(socketPath))).resolves.toBe(false);
    });

    it('WHEN the supervisor runs THEN it leaves server.log as it was', async (): Promise<void> => {
      const logPath = join(copy.directory, '.atomizer/server.log');

      await writeFile(logPath, PREVIOUS_LOG);
      await runSupervisor(copy.directory, 'playwright.config.ts', new PassThrough(), PLAYWRIGHT_RUNNER_STUB);

      await expect(readFile(logPath, 'utf8')).resolves.toBe(PREVIOUS_LOG);
      await expect(exists(`${logPath}.1`)).resolves.toBe(false);
    });
  });

  describe('GIVEN a free rendezvous and a package with idleMs 500', (): void => {
    it(
      'WHEN one client is served and leaves THEN the supervisor exits and frees the rendezvous',
      async (): Promise<void> => {
        const run = runSupervisor(copy.directory, 'playwright.config.ts', new PassThrough(), PLAYWRIGHT_RUNNER_STUB);

        const client = await connectWhenListening(socketPath);
        const token = ownRendezvousToken(socketPath);
        const message = await readyMessage(client, token);

        client.destroy();
        await run;

        expect(message.state).toBe('ready');
        await expect(exists(socketPath)).resolves.toBe(false);
        await expect(exists(lockPathOf(socketPath))).resolves.toBe(false);
      },
      RUN_TIMEOUT_MS
    );
  });

  describe('GIVEN a free rendezvous and a server.log from a previous run', (): void => {
    it(
      'WHEN the supervisor claims the rendezvous THEN the previous log moves to server.log.1 and server.log starts over',
      async (): Promise<void> => {
        const logPath = join(copy.directory, '.atomizer/server.log');

        await writeFile(logPath, PREVIOUS_LOG);

        const run = runSupervisor(copy.directory, 'playwright.config.ts', new PassThrough(), PLAYWRIGHT_RUNNER_STUB);
        const client = await connectWhenListening(socketPath);

        const token = ownRendezvousToken(socketPath);

        await readyMessage(client, token);
        client.destroy();
        await run;

        await expect(readFile(`${logPath}.1`, 'utf8')).resolves.toBe(PREVIOUS_LOG);
        await expect(readFile(logPath, 'utf8')).resolves.toBe('');
      },
      RUN_TIMEOUT_MS
    );
  });

  describe('GIVEN a package whose second webServer cannot be spawned', (): void => {
    beforeEach((): void => {
      vi.stubEnv('ATOMIZER_FIXTURE_SERVER', 'second-throws');
    });

    afterEach(async (): Promise<void> => {
      const pids = await startedPids(copy.directory);

      pids.filter(isAlive).forEach((pid): boolean => process.kill(pid, 'SIGKILL'));
    });

    it(
      'WHEN the supervisor has exited THEN the first web server is stopped',
      async (): Promise<void> => {
        await runSupervisor(copy.directory, 'playwright.config.ts', new PassThrough(), PLAYWRIGHT_RUNNER_STUB);

        const pids = await startedPids(copy.directory);
        const areStopped = await waitUntil((): boolean => !pids.some(isAlive), STOP_TIMEOUT_MS);

        expect(pids).toHaveLength(1);
        expect(areStopped).toBe(true);
      },
      RUN_TIMEOUT_MS
    );
  });
});
