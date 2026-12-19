import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import type { AddressInfo, Server, Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { startPlainServers } from './plain-run.ts';
import type { WaitFact, WebServerFact } from '../../shared/atomizer/common/atomizer.type.ts';
import type { VitestServerFact } from '../../shared/vitest/common/vitest-provided.type.ts';
import { ServerFailedException } from '../common/server-failed.exception.ts';
import { stopServer } from '../data-access/server.process.ts';
import { isAlive, waitUntil } from '../test/utils/static-server.spec.util.ts';

const IS_WINDOWS = process.platform === 'win32';
const PIDS_LOG = 'pids.log';
const STOP_TIMEOUT_MS = 3000;
const MARK = 'ATOMIZER_PLAIN_MARK';
const EVENTS = ['SIGINT', 'SIGTERM', 'exit'];
const STOP_ERROR = new Error('cannot stop');

/** Logs its pid, prints `up 7` and stays until SIGKILL. */
const STUBBORN_STEPS = [
  "process.on('SIGTERM', () => {})",
  `require('node:fs').appendFileSync('${PIDS_LOG}', process.pid + ' ')`,
  "console.log('up 7')",
  'setInterval(() => {}, 1000)'
];
const STUBBORN_SOURCE = STUBBORN_STEPS.join('; ');
const UP_PATTERN = { flags: '', source: 'up (?<atomizer_plain_mark>\\d+)' };
const UP: WaitFact = { stdout: UP_PATTERN };
const SLOW_SHUTDOWN: WebServerFact['gracefulShutdown'] = { signal: 'SIGTERM', timeout: 1000 };
const STUBBORN: VitestServerFact = { command: `node -e "${STUBBORN_SOURCE}"`, gracefulShutdown: SLOW_SHUTDOWN, wait: UP };
const FAILING: VitestServerFact = { command: `node -e "console.error('no luck'); process.exit(1)"`, wait: UP };

vi.mock(import('../data-access/server.process.ts'), { spy: true });

const listenersNow = (): unknown[][] => EVENTS.map((event) => process.rawListeners(event));

const isAddressInfo = (address: AddressInfo | string | null): address is AddressInfo =>
  typeof address === 'object' && address !== null;

/** SIGKILL is sent when this is asked, but the process can still be there for a moment. */
const areStopped = async (pids: number[]): Promise<boolean> => waitUntil((): boolean => !pids.some(isAlive), STOP_TIMEOUT_MS);

describe('FEATURE: plain run', (): void => {
  const exit = vi.fn<(code?: number | string | null) => never>();
  let configDir = '';
  let teardown: (() => Promise<void>) | undefined;

  const readPids = async (): Promise<number[]> => {
    const text = await readFile(join(configDir, PIDS_LOG), 'utf8').catch((): string => '');

    return text.split(' ').filter(Boolean).map(Number);
  };

  beforeEach(async (): Promise<void> => {
    configDir = await mkdtemp(join(tmpdir(), 'atomizer-plain-'));
    teardown = undefined;
    vi.stubEnv(MARK, undefined);
    vi.spyOn(process, 'exit').mockImplementation(exit);
  });

  afterEach(async (): Promise<void> => {
    await teardown?.();

    const pids = await readPids();

    pids.filter(isAlive).forEach((pid): boolean => process.kill(pid, 'SIGKILL'));
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    await rm(configDir, { force: true, recursive: true });
  });

  describe('GIVEN a server that captures a value', (): void => {
    it('WHEN it is ready THEN the value is in process.env, and the teardown stops it and puts the listeners back', async (): Promise<void> => {
      const before = listenersNow();

      const stop = await startPlainServers([STUBBORN], configDir);
      const captured = process.env[MARK];

      await stop();

      const pids = await readPids();
      const after = listenersNow();

      expect(captured).toBe('7');
      expect(pids).toHaveLength(1);
      await expect(areStopped(pids)).resolves.toBe(true);
      expect(after).toStrictEqual(before);
    });
  });

  describe('GIVEN a server that fails after another one started', (): void => {
    it('WHEN they are started THEN it throws the log tail, stops the first and puts the listeners back', async (): Promise<void> => {
      const before = listenersNow();

      const error = await startPlainServers([STUBBORN, FAILING], configDir).catch((reason: unknown): unknown => reason);

      const pids = await readPids();
      const after = listenersNow();

      expect(error).toBeInstanceOf(ServerFailedException);
      expect(error).toHaveProperty('logTail', expect.stringContaining('no luck'));
      expect(pids).toHaveLength(1);
      await expect(areStopped(pids)).resolves.toBe(true);
      expect(process.env[MARK]).toBeUndefined();
      expect(after).toStrictEqual(before);
    });
  });

  describe('GIVEN a server with its own env', (): void => {
    it('WHEN it is started THEN the server gets that env', async (): Promise<void> => {
      const command = `node -e "console.log('up ' + process.env.PLAIN_VALUE); setInterval(() => {}, 1000)"`;
      const env = { ['PLAIN_VALUE']: '42' };

      teardown = await startPlainServers([{ command, env, timeout: 5000, wait: UP }], configDir);

      expect(process.env[MARK]).toBe('42');
    }, 10_000);
  });

  describe('GIVEN a server that cannot be stopped', (): void => {
    beforeEach((): void => {
      vi.mocked(stopServer).mockRejectedValueOnce(STOP_ERROR);
    });

    it('WHEN the one after it fails to start THEN it throws the failed start and puts the listeners back', async (): Promise<void> => {
      const before = listenersNow();

      const error = await startPlainServers([STUBBORN, FAILING], configDir).catch((reason: unknown): unknown => reason);

      const after = listenersNow();

      expect(stopServer).toHaveBeenCalledTimes(2);
      expect(error).toBeInstanceOf(ServerFailedException);
      expect(error).toHaveProperty('logTail', expect.stringContaining('no luck'));
      expect(after).toStrictEqual(before);
    });

    it('WHEN the teardown runs THEN it rejects with the reason and puts the listeners back', async (): Promise<void> => {
      const before = listenersNow();
      const stop = await startPlainServers([STUBBORN], configDir);

      const error = await stop().catch((reason: unknown): unknown => reason);

      const after = listenersNow();

      expect(error).toHaveProperty('errors', [STOP_ERROR]);
      expect(after).toStrictEqual(before);
    });
  });

  describe('GIVEN a server whose url cannot be read', (): void => {
    it('WHEN it is started THEN it throws a server failure that keeps the reason', async (): Promise<void> => {
      const fact: VitestServerFact = { ...STUBBORN, url: 'not a url' };

      const error = await startPlainServers([fact], configDir).catch((reason: unknown): unknown => reason);

      expect(error).toBeInstanceOf(ServerFailedException);
      expect(error).toHaveProperty('details', expect.stringMatching(/url/i));
    });
  });

  describe.skipIf(IS_WINDOWS)('GIVEN a first server that is slow to stop and a second one about to start', (): void => {
    let silent: Server;
    let sockets: Socket[];

    /** Its url accepts connections and never answers, so the probe before the spawn waits. */
    const silentServer = (): VitestServerFact => {
      const address = silent.address();
      const port = isAddressInfo(address) ? address.port : 0;
      const fact: VitestServerFact = { ...STUBBORN, url: `http://127.0.0.1:${String(port)}/` };

      return fact;
    };

    const endProbe = (): void => {
      silent.close();
      sockets.forEach((socket): Socket => socket.destroy());
    };

    beforeEach(async (): Promise<void> => {
      sockets = [];
      silent = createServer((socket): void => void sockets.push(socket));
      silent.listen(0, '127.0.0.1');
      await once(silent, 'listening');
    });

    afterEach((): void => {
      silent.close();
    });

    it('WHEN SIGINT arrives THEN the second one is stopped too before the process exits', async (): Promise<void> => {
      const second = silentServer();

      const starting = startPlainServers([STUBBORN, second], configDir).catch((reason: unknown): unknown => reason);

      // The probe of the second server's url waits for an answer, so nothing is spawned for it yet.
      await vi.waitFor((): void => expect(sockets).toHaveLength(1), { timeout: 10_000 });
      process.emit('SIGINT');
      endProbe();
      await vi.waitFor((): void => expect(exit).toHaveBeenCalledExactlyOnceWith(130), { timeout: 10_000 });

      const pids = await readPids();
      const wereStopped = await areStopped(pids);

      pids.filter(isAlive).forEach((pid): boolean => process.kill(pid, 'SIGKILL'));
      await starting;

      expect(pids).toHaveLength(2);
      expect(wereStopped).toBe(true);
    }, 20_000);

    it('WHEN SIGINT arrives and the second one belongs to another project THEN both are stopped before the process exits', async (): Promise<void> => {
      teardown = await startPlainServers([STUBBORN], configDir);

      const second = silentServer();
      const starting = startPlainServers([second], configDir).catch((reason: unknown): unknown => reason);

      await vi.waitFor((): void => expect(sockets).toHaveLength(1), { timeout: 10_000 });
      process.emit('SIGINT');
      endProbe();
      await vi.waitFor((): void => expect(exit).toHaveBeenCalledExactlyOnceWith(130), { timeout: 10_000 });

      const pids = await readPids();
      const wereStopped = await areStopped(pids);

      pids.filter(isAlive).forEach((pid): boolean => process.kill(pid, 'SIGKILL'));
      await starting;

      expect(pids).toHaveLength(2);
      expect(wereStopped).toBe(true);
    }, 20_000);
  });
});
