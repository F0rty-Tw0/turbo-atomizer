import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import type { Server, Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { listenAsSupervisor } from '../test/utils/fake-supervisor.spec.util.ts';
import { ownRendezvousPath, ownRendezvousToken } from './rendezvous.ts';
import { ensureServer } from './server-lease.ts';
import { startSupervisor } from './supervisor-start.ts';

vi.mock('./supervisor-start.ts');

const SUPERVISOR_PATH = '/pkg/supervisor.js';
const CONFIG_FILE = 'vitest.config.ts';
const READY_LINE = '{"state":"ready","env":{}}\n';

const answerReady = (socket: Socket): void => void socket.write(READY_LINE);

describe('FEATURE: server lease runner args', (): void => {
  describe('GIVEN a package whose supervisor is not running', (): void => {
    let packageDir: string;
    let supervisor: Server | undefined;

    beforeEach(async (): Promise<void> => {
      packageDir = await mkdtemp(join(tmpdir(), 'atomizer-lease-args-'));
      supervisor = undefined;
      vi.mocked(startSupervisor).mockImplementation(async (): Promise<void> => {
        const socketPath = ownRendezvousPath(packageDir);

        supervisor = await listenAsSupervisor(socketPath, ownRendezvousToken(socketPath), answerReady);
      });
    });

    afterEach(async (): Promise<void> => {
      if (supervisor !== undefined) {
        supervisor.close();
        await once(supervisor, 'close');
      }

      await rm(packageDir, { force: true, recursive: true });
    });

    it('WHEN an exec leases the server with runner args THEN the supervisor is started with them', async (): Promise<void> => {
      const held = await ensureServer(packageDir, CONFIG_FILE, SUPERVISOR_PATH, ['vitest']);

      held.release();
      expect(startSupervisor).toHaveBeenCalledExactlyOnceWith(SUPERVISOR_PATH, packageDir, CONFIG_FILE, ['vitest']);
    });
  });
});
