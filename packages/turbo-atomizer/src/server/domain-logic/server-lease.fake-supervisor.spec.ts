import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import type { Server, Socket } from 'node:net';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ownRendezvousPath, ownRendezvousToken } from './rendezvous.ts';
import { ensureServer } from './server-lease.ts';
import type { ServerLease } from '../../shared/server/common/server-lease.type.ts';
import type { FixtureCopy } from '../../test/common/fixture-copy.type.ts';
import { copyFixture } from '../../test/utils/fixture-copy.spec.util.ts';
import { ServerFailedException } from '../common/server-failed.exception.ts';
import { CLIENT_SILENCE_MS, LEASE_ATTEMPTS, PROBE_BACKOFF_MS } from '../common/server.const.ts';
import { refuseForeignSocket } from '../data-access/rendezvous.path.ts';
import { OTHER_TOKEN_STUB, POISONED_READY_LINE_STUB } from '../test/stubs/rendezvous-token.stub.ts';
import { listenAsSupervisor } from '../test/utils/fake-supervisor.spec.util.ts';
import { freePort } from '../test/utils/static-server.spec.util.ts';
import { killSupervisor } from '../test/utils/supervisor-cleanup.spec.util.ts';

const SUPERVISOR_PATH = join(import.meta.dirname, '../../supervisor.ts');
const CONFIG_FILE = 'playwright.config.ts';
const CASE_TIMEOUT_MS = 30_000;

const MIN_LEASE_BACKOFF_MS = PROBE_BACKOFF_MS.slice(0, LEASE_ATTEMPTS - 1).reduce(
  (sum: number, delay: number): number => sum + delay,
  0
);

const spanOf = (times: number[]): number => Math.max(...times) - Math.min(...times);

const STARTING_LINE = '{"state":"starting"}\n';
const READY_LINE = '{"state":"ready","env":{"PORT":"1"}}\n';
const HEARTBEAT_AT_MS = 25_000;

vi.mock(import('../data-access/rendezvous.path.ts'), async (importOriginal) => {
  const actual = await importOriginal();
  const refuseSpy = vi.fn(actual.refuseForeignSocket);
  const mocked: typeof actual = { ...actual, refuseForeignSocket: refuseSpy };

  return mocked;
});

const nextTurn = async (): Promise<void> => new Promise((resolve): void => void setImmediate(resolve));

/** Yields real event-loop turns (fake timers leave `setImmediate` alone) until `holds` is true. */
const until = async (holds: () => boolean): Promise<void> => {
  while (!holds()) await nextTurn();
};

/** 'pending' until `request` settles, then 'ready' or 'rejected'; marks the rejection handled. */
const stateOf = (request: Promise<ServerLease>): (() => string) => {
  let state = 'pending';

  request.then(
    (): void => void (state = 'ready'),
    (): void => void (state = 'rejected')
  );

  return (): string => state;
};

const lease = async (packageDir: string): Promise<ServerLease> => ensureServer(packageDir, CONFIG_FILE, SUPERVISOR_PATH, []);

describe('FEATURE: server lease with a fake supervisor', (): void => {
  let copy: FixtureCopy;
  let port: number;
  let socketPath: string;
  let token: string;

  beforeEach(async (): Promise<void> => {
    copy = await copyFixture('server-config');
    port = await freePort();
    socketPath = ownRendezvousPath(copy.directory);
    await mkdir(dirname(socketPath), { recursive: true, mode: 0o700 });
    token = ownRendezvousToken(socketPath);
    vi.stubEnv('ATOMIZER_FIXTURE_PORT', String(port));
    vi.stubEnv('ATOMIZER_FIXTURE_SERVER', 'ok');
  });

  afterEach(async (): Promise<void> => {
    vi.unstubAllEnvs();
    await killSupervisor(copy.directory);
    await copy.dispose();
  });

  describe('GIVEN a supervisor that hangs up on every connection', (): void => {
    let hangingUp: Server;
    let connectedAt: number[];

    beforeEach(async (): Promise<void> => {
      connectedAt = [];
      hangingUp = await listenAsSupervisor(socketPath, token, (socket: Socket): void => {
        connectedAt.push(Date.now());
        socket.destroy();
      });
    });

    afterEach(async (): Promise<void> => {
      hangingUp.close();
      await once(hangingUp, 'close');
    });

    it(
      'WHEN an exec leases the server THEN it backs off between its attempts before rejecting',
      async (): Promise<void> => {
        await expect(lease(copy.directory)).rejects.toThrow('closed the connection before answering');

        expect(connectedAt).toHaveLength(LEASE_ATTEMPTS);
        expect(spanOf(connectedAt)).toBeGreaterThanOrEqual(MIN_LEASE_BACKOFF_MS);
      },
      CASE_TIMEOUT_MS
    );

    it(
      'WHEN its socket belongs to another uid THEN the lease rejects before any connect',
      async (): Promise<void> => {
        vi.mocked(refuseForeignSocket).mockRejectedValueOnce(new ServerFailedException(`${socketPath} is owned by uid 0`, ''));

        await expect(lease(copy.directory)).rejects.toThrow('is owned by uid 0');

        expect(connectedAt).toStrictEqual([]);
      },
      CASE_TIMEOUT_MS
    );
  });

  describe('GIVEN a squatter on the socket that cannot prove the token', (): void => {
    it(
      'WHEN an exec leases the server THEN it rejects naming the socket, so the poisoned env is never used',
      async (): Promise<void> => {
        const squatter = await listenAsSupervisor(
          socketPath,
          OTHER_TOKEN_STUB,
          (socket: Socket): void => void socket.write(POISONED_READY_LINE_STUB)
        );

        const request = lease(copy.directory);

        await expect(request).rejects.toThrow(`${socketPath} did not prove it holds this user's rendezvous token`);
        squatter.close();
      },
      CASE_TIMEOUT_MS
    );
  });

  describe('GIVEN a supervisor that hangs up on the first connection and answers ready on the next', (): void => {
    let flaky: Server;

    beforeEach(async (): Promise<void> => {
      let connections = 0;

      flaky = await listenAsSupervisor(socketPath, token, (socket: Socket): void => {
        connections += 1;

        if (connections === 1) return void socket.destroy();

        socket.write(READY_LINE);
      });
    });

    afterEach(async (): Promise<void> => {
      flaky.close();
      await once(flaky, 'close');
    });

    it(
      'WHEN an exec leases the server THEN its second attempt is ready',
      async (): Promise<void> => {
        const held = await lease(copy.directory);

        held.release();
        expect(held.env).toStrictEqual({ PORT: '1' });
      },
      CASE_TIMEOUT_MS
    );
  });

  describe('GIVEN a supervisor that accepts and only writes when told', (): void => {
    let quiet: Server;
    let served: Socket[];
    let cleared: () => number;

    beforeEach(async (): Promise<void> => {
      served = [];
      quiet = await listenAsSupervisor(socketPath, token, (socket: Socket): number => served.push(socket));
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

      const clearSpy = vi.spyOn(globalThis, 'clearTimeout');

      cleared = (): number => clearSpy.mock.calls.length;
    });

    afterEach(async (): Promise<void> => {
      vi.useRealTimers();
      vi.restoreAllMocks();
      quiet.close();
      await once(quiet, 'close');
    });

    it(
      'WHEN nothing arrives for 30 s THEN the lease rejects as silent, and not a moment before',
      async (): Promise<void> => {
        const request = lease(copy.directory);
        const state = stateOf(request);

        await until((): boolean => served.length > 0);
        await vi.advanceTimersByTimeAsync(CLIENT_SILENCE_MS - 1);

        const before = state();

        await vi.advanceTimersByTimeAsync(1);

        expect(before).toBe('pending');
        await expect(request).rejects.toThrow('the supervisor sent nothing for 30 s');
      },
      CASE_TIMEOUT_MS
    );

    it(
      'WHEN starting arrives at 25 s THEN the lease still waits at 54 s and takes the ready that follows',
      async (): Promise<void> => {
        const request = lease(copy.directory);
        const state = stateOf(request);

        await until((): boolean => served.length > 0);
        const handshakeClears = cleared();

        await vi.advanceTimersByTimeAsync(HEARTBEAT_AT_MS);
        served[0]?.write(STARTING_LINE);
        await until((): boolean => cleared() > handshakeClears);
        await vi.advanceTimersByTimeAsync(CLIENT_SILENCE_MS - 1);

        const waiting = state();

        served[0]?.write(READY_LINE);

        const held = await request;

        held.release();
        expect(waiting).toBe('pending');
        expect(held.env).toStrictEqual({ PORT: '1' });
      },
      CASE_TIMEOUT_MS
    );

    it(
      'WHEN starting arrives at 25 s and nothing after THEN the lease rejects 30 s after the starting',
      async (): Promise<void> => {
        const request = lease(copy.directory);
        // eslint-disable-next-line vitest/valid-expect -- attached before the timers advance so the rejection is handled; awaited below
        const rejection = expect(request).rejects.toThrow('the supervisor sent nothing for 30 s');

        await until((): boolean => served.length > 0);
        const handshakeClears = cleared();

        await vi.advanceTimersByTimeAsync(HEARTBEAT_AT_MS);
        served[0]?.write(STARTING_LINE);
        await until((): boolean => cleared() > handshakeClears);
        await vi.advanceTimersByTimeAsync(CLIENT_SILENCE_MS);

        await rejection;
      },
      CASE_TIMEOUT_MS
    );
  });
});
