import { once } from 'node:events';
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

import { afterEach, beforeEach, describe, expect, it, onTestFailed, vi } from 'vitest';

import type { WebServerFact } from '../../shared/atomizer/common/atomizer.type.ts';
import { fixtureDirectory } from '../../test/utils/fixture-copy.spec.util.ts';
import type { RunningServer, ServerChild } from '../common/server.type.ts';
import { WEB_SERVER_FACT_STUB } from '../test/stubs/web-server.stub.ts';
import { isAlive, waitUntil } from '../test/utils/static-server.spec.util.ts';
import { killOnExit, spawnServer, stopServer } from './server.process.ts';

const IS_WINDOWS = process.platform === 'win32';
const REAP_MS = 2000;
const HUNG_TASKKILL_S = 20;
const EXIT_LIMIT_MS = 10_000;
const IDLE_SERVER = `node -e "setInterval(() => {}, 1000); console.log('up')"`;
const IGNORE_SIGTERM = `node -e "process.on('SIGTERM', () => {}); setInterval(() => {}, 1000); console.log('up')"`;
const REPORT_SIGINT = `node -e "process.on('SIGINT', () => { console.log('got SIGINT'); process.exit(0); }); setInterval(() => {}, 1000); console.log('up')"`;

const firstLine = async (child: ServerChild): Promise<string> => {
  const lines = createInterface({ input: child.stdout });
  const event = await once(lines, 'line');
  const line: unknown = event[0];

  return String(line);
};

const stdoutOf = async (child: ServerChild): Promise<string> => {
  const chunks: string[] = [];

  child.stdout.on('data', (chunk: Buffer): number => chunks.push(chunk.toString()));

  return new Promise((resolve): void => {
    child.once('close', (): void => resolve(chunks.join('')));
  });
};

/** The `exit` listeners that `act` adds; a real `exit` event would also run the ones of vitest. */
const addedExitListeners = (act: () => void): NodeJS.ExitListener[] => {
  const before = process.listeners('exit');

  act();

  return process.listeners('exit').filter((listener): boolean => !before.includes(listener));
};

/** Timers that keep this process alive; an unref'd one does not count. */
const liveTimerCount = (): number => process.getActiveResourcesInfo().filter((type): boolean => type === 'Timeout').length;

const running = (child: ServerChild, fact: WebServerFact): RunningServer => {
  const server: RunningServer = { child, fact };

  return server;
};

describe('FEATURE: server process', (): void => {
  let directory: string;

  beforeEach(async (): Promise<void> => {
    directory = await mkdtemp(join(tmpdir(), 'atomizer-process-'));
  });

  afterEach(async (): Promise<void> => {
    await rm(directory, { force: true, recursive: true });
  });

  describe('GIVEN a command printing its cwd and env', (): void => {
    it('WHEN it is spawned THEN it runs through the shell in the cwd with exactly the env given', async (): Promise<void> => {
      const env = { PATH: process.env['PATH'] ?? '', ['PROBE_VALUE']: 'from-env' };
      const command = `node -e "console.log(process.cwd() + ' ' + process.env.PROBE_VALUE + ' ' + process.env.HOME)"`;

      const output = stdoutOf(spawnServer(command, directory, env));

      await expect(output).resolves.toBe(`${directory} from-env undefined\n`);
    });
  });

  describe('GIVEN a shell command whose server runs as a grandchild', (): void => {
    it('WHEN the server is stopped THEN the whole process group is gone', async (): Promise<void> => {
      const script = join(fixtureDirectory('server-config'), 'static-server.mjs');
      const startsLog = join(directory, 'starts.log');
      const command = `node ${script} --starts-log ${startsLog} & wait`;
      const child = spawnServer(command, directory, { PATH: process.env['PATH'] ?? '' });

      await firstLine(child);

      const grandchildPid = Number(await readFile(startsLog, 'utf8'));

      await stopServer(running(child, WEB_SERVER_FACT_STUB));

      const isGone = await waitUntil((): boolean => !isAlive(grandchildPid), REAP_MS);

      expect(isGone).toBe(true);
    });
  });

  describe('GIVEN a server that exits on SIGTERM', (): void => {
    it('WHEN it is stopped THEN no graceful timeout keeps the supervisor process alive', async (): Promise<void> => {
      const child = spawnServer(IDLE_SERVER, directory, { PATH: process.env['PATH'] ?? '' });

      await firstLine(child);

      // Vitest's own short reporting timers must end first, or one still pending after the stop would fail the check
      await waitUntil((): boolean => liveTimerCount() === 0, REAP_MS);
      await stopServer(running(child, WEB_SERVER_FACT_STUB));

      expect(liveTimerCount()).toBe(0);
    });
  });

  describe('GIVEN a server that ignores SIGTERM', (): void => {
    it('WHEN it is stopped with a short graceful timeout THEN it is killed', async (): Promise<void> => {
      const gracefulShutdown = { signal: 'SIGTERM' as const, timeout: 200 };
      const fact: WebServerFact = { ...WEB_SERVER_FACT_STUB, gracefulShutdown };
      const child = spawnServer(IGNORE_SIGTERM, directory, { PATH: process.env['PATH'] ?? '' });

      await firstLine(child);
      await stopServer(running(child, fact));

      const isGone = await waitUntil((): boolean => !isAlive(child.pid ?? 0), REAP_MS);

      expect(isGone).toBe(true);
    });
  });

  describe('GIVEN a gracefulShutdown signal of SIGINT', (): void => {
    it('WHEN the server is stopped THEN it receives SIGINT', async (): Promise<void> => {
      const gracefulShutdown = { signal: 'SIGINT' as const, timeout: 2000 };
      const fact: WebServerFact = { ...WEB_SERVER_FACT_STUB, gracefulShutdown };
      const child = spawnServer(REPORT_SIGINT, directory, { PATH: process.env['PATH'] ?? '' });
      const output = stdoutOf(child);

      await firstLine(child);
      await stopServer(running(child, fact));

      await expect(output).resolves.toContain('got SIGINT');
    });
  });

  describe.skipIf(IS_WINDOWS)('GIVEN a server to kill on exit whose shell ends before it does', (): void => {
    it('WHEN the process exits THEN the server is killed', async (): Promise<void> => {
      const startsLog = join(directory, 'starts.log');
      const script = join(fixtureDirectory('server-config'), 'static-server.mjs');
      const command = `node ${script} --ignore-sigterm --starts-log ${startsLog} & wait`;
      const child = spawnServer(command, directory, { PATH: process.env['PATH'] ?? '' });
      const exited = once(child, 'exit');

      await firstLine(child);

      const serverPid = Number(await readFile(startsLog, 'utf8'));

      onTestFailed((): void => void process.kill(serverPid, 'SIGKILL'));

      child.kill('SIGTERM');
      await exited;

      const added = addedExitListeners((): void => void killOnExit(running(child, WEB_SERVER_FACT_STUB)));

      added.forEach((onExit): void => onExit(0));
      added.forEach((onExit): NodeJS.Process => process.removeListener('exit', onExit));

      const isGone = await waitUntil((): boolean => !isAlive(serverPid), REAP_MS);

      expect(isGone).toBe(true);
    });
  });

  describe.skipIf(IS_WINDOWS)('GIVEN Windows and a server to stop or to kill on exit', (): void => {
    let child: ServerChild;
    let onExit: NodeJS.ExitListener | undefined;
    let stopOnWindows: (server: RunningServer) => Promise<void>;

    const taskkillCalls = async (): Promise<string> => readFile(join(directory, 'calls.log'), 'utf8').catch((): string => '');

    beforeEach(async (): Promise<void> => {
      const platform = { value: 'win32' };
      const path = `${directory}:${process.env['PATH'] ?? ''}`;
      const taskkill = join(directory, 'taskkill');

      await writeFile(taskkill, `#!/bin/sh\necho "$@" >> ${directory}/calls.log\n`);
      await chmod(taskkill, 0o755);
      child = spawnServer(IDLE_SERVER, directory, { PATH: process.env['PATH'] ?? '' });
      await firstLine(child);

      vi.stubEnv('PATH', path);
      vi.stubGlobal('process', Object.create(process, { platform }));
      vi.resetModules();

      const windows = await import('./server.process.ts');

      vi.unstubAllGlobals();
      stopOnWindows = windows.stopServer;
      [onExit] = addedExitListeners((): void => void windows.killOnExit(running(child, WEB_SERVER_FACT_STUB)));
    });

    afterEach(async (): Promise<void> => {
      if (onExit !== undefined) process.removeListener('exit', onExit);

      vi.unstubAllEnvs();
      await stopServer(running(child, WEB_SERVER_FACT_STUB));
    });

    it('WHEN the process exits THEN taskkill has ended its tree before the exit goes on', async (): Promise<void> => {
      onExit?.(0);

      await expect(taskkillCalls()).resolves.toBe(`/pid ${String(child.pid)} /T /F\n`);
    });

    it('WHEN it has exited by itself THEN its pid is left alone, because another process can have it', async (): Promise<void> => {
      await stopServer(running(child, WEB_SERVER_FACT_STUB));
      onExit?.(0);

      await expect(taskkillCalls()).resolves.toBe('');
    });

    it('WHEN it is stopped THEN taskkill ends its tree', async (): Promise<void> => {
      await stopOnWindows(running(child, WEB_SERVER_FACT_STUB));

      await expect(taskkillCalls()).resolves.toBe(`/pid ${String(child.pid)} /T /F\n`);
    });

    it('WHEN it is stopped after it has exited by itself THEN its pid is left alone', async (): Promise<void> => {
      await stopServer(running(child, WEB_SERVER_FACT_STUB));
      await stopOnWindows(running(child, WEB_SERVER_FACT_STUB));

      await expect(taskkillCalls()).resolves.toBe('');
    });

    it('WHEN there is no taskkill THEN the exit goes on', (): void => {
      vi.stubEnv('PATH', '');

      expect((): void => onExit?.(0)).not.toThrow();
    });

    it('WHEN taskkill hangs THEN the exit goes on after a limited time', { timeout: 30_000 }, async (): Promise<void> => {
      await writeFile(
        join(directory, 'taskkill'),
        `#!/bin/sh\necho called >> ${directory}/calls.log\nexec sleep ${HUNG_TASKKILL_S}\n`
      );

      const startedAt = Date.now();

      onExit?.(0);

      expect(Date.now() - startedAt).toBeLessThan(EXIT_LIMIT_MS);
      await expect(taskkillCalls()).resolves.toBe('called\n');
    });
  });
});
