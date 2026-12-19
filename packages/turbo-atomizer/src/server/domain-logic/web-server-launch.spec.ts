import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { launchWebServer } from './web-server-launch.ts';
import type { WaitFact, WebServerFact } from '../../shared/atomizer/common/atomizer.type.ts';
import { fixtureDirectory } from '../../test/utils/fixture-copy.spec.util.ts';
import type { LaunchOptions, LaunchOutcome, LaunchPlace, RunningServer } from '../common/server.type.ts';
import { stopServer } from '../data-access/server.process.ts';
import type { StaticServer } from '../test/common/server.type.ts';
import { WEB_SERVER_FACT_STUB } from '../test/stubs/web-server.stub.ts';
import { freePort, freePorts, startStaticServer } from '../test/utils/static-server.spec.util.ts';

const configDir = fixtureDirectory('server-config');
const env = { PATH: process.env['PATH'] ?? '' };
const place: LaunchPlace = { configDir, env };
const PLAIN: LaunchOptions = { allowUnprobed: true, reuseExisting: false };
const SILENT_COMMAND = 'node -e "setInterval(() => {}, 1000)"';
const unprinted = { source: 'never printed', flags: '' };
const NEVER_PRINTED: WaitFact = { stdout: unprinted };

const stopLaunched = async (outcome: LaunchOutcome | undefined): Promise<void> => {
  if (outcome?.server !== undefined) await stopServer(outcome.server);
};

describe('FEATURE: web server launch', (): void => {
  let directory: string;
  let startsLog: string;
  let outcome: LaunchOutcome | undefined;

  beforeEach(async (): Promise<void> => {
    directory = await mkdtemp(join(tmpdir(), 'atomizer-launch-'));
    startsLog = join(directory, 'starts.log');
    outcome = undefined;
  });

  afterEach(async (): Promise<void> => {
    await stopLaunched(outcome);
    await rm(directory, { force: true, recursive: true });
  });

  describe('GIVEN a server already answering on the url', (): void => {
    let existing: StaticServer;

    beforeEach(async (): Promise<void> => {
      existing = await startStaticServer([]);
    });

    afterEach(async (): Promise<void> => {
      await existing.stop();
    });

    it('WHEN it is launched THEN it is reused and nothing is spawned', async (): Promise<void> => {
      const url = `http://127.0.0.1:${String(existing.port)}/index.html`;
      const fact: WebServerFact = { command: `node static-server.mjs --starts-log ${startsLog}`, url };

      outcome = await launchWebServer(fact, place, new PassThrough());

      expect(outcome).toStrictEqual({ ok: true, env: {}, server: undefined });
      await expect(readFile(startsLog, 'utf8')).rejects.toThrow('ENOENT');
    });

    it.each(['url', 'port'] as const)(
      'WHEN it is launched with reuse off THEN it fails, names the %s and spawns nothing',
      async (field): Promise<void> => {
        const { port } = existing;
        const url = `http://127.0.0.1:${String(port)}/index.html`;
        const names = { port: `port ${String(port)}`, url };
        const targets = { port, url };
        const fact: WebServerFact = { command: `node static-server.mjs --starts-log ${startsLog}`, [field]: targets[field] };

        outcome = await launchWebServer(fact, place, new PassThrough(), PLAIN);

        expect(outcome).toMatchObject({ ok: false, logTail: '', server: undefined });
        expect(outcome).toHaveProperty('message', expect.stringContaining(`${names[field]} is already in use`));
        await expect(readFile(startsLog, 'utf8')).rejects.toThrow('ENOENT');
      }
    );

    it('WHEN it is reused THEN onSpawn is never called', async (): Promise<void> => {
      const onSpawn = vi.fn<(server: RunningServer) => void>();
      const fact: WebServerFact = { ...WEB_SERVER_FACT_STUB, port: existing.port };

      outcome = await launchWebServer(fact, place, new PassThrough(), { allowUnprobed: false, onSpawn, reuseExisting: true });

      expect(outcome.ok).toBe(true);
      expect(onSpawn).not.toHaveBeenCalled();
    });
  });

  describe('GIVEN a command that serves the url after a delay', (): void => {
    it('WHEN it is launched THEN it is spawned in the config dir and ready', async (): Promise<void> => {
      const port = await freePort();
      const url = `http://127.0.0.1:${String(port)}/index.html`;
      const fact: WebServerFact = { command: `node static-server.mjs --port ${String(port)} --delay 200`, url };

      outcome = await launchWebServer(fact, place, new PassThrough());

      expect(outcome.ok).toBe(true);
      expect(outcome.server?.child.pid).toBeTypeOf('number');
    });
  });

  describe('GIVEN a wait pattern with a named group', (): void => {
    it('WHEN the server prints it THEN the group is captured as an upper-cased env entry', async (): Promise<void> => {
      const port = await freePort();
      const stdout = { source: 'ready on (?<served_port>\\d+)', flags: '' };
      const wait = { stdout };
      const expectedEnv = { ['SERVED_PORT']: String(port) };
      const fact: WebServerFact = { command: `node static-server.mjs --port ${String(port)}`, port, wait };

      outcome = await launchWebServer(fact, place, new PassThrough());

      expect(outcome.ok).toBe(true);
      expect(outcome).toHaveProperty('env', expectedEnv);
    });
  });

  describe('GIVEN a command that exits 1', (): void => {
    it('WHEN it is launched THEN it fails with the exit code and the log tail', async (): Promise<void> => {
      const port = await freePort();
      const command = `node -e "console.error('launch failed loudly'); process.exit(1)"`;
      const fact: WebServerFact = { command, port };

      outcome = await launchWebServer(fact, place, new PassThrough());

      expect(outcome.ok).toBe(false);
      expect(outcome).toHaveProperty('message', expect.stringContaining('code 1'));
      expect(outcome).toHaveProperty('logTail', expect.stringContaining('launch failed loudly'));
    });
  });

  describe('GIVEN a command that never serves its port', (): void => {
    it('WHEN the timeout passes THEN it fails as timed out and the server is handed back for stopping', async (): Promise<void> => {
      const port = await freePort();
      const fact: WebServerFact = { ...WEB_SERVER_FACT_STUB, command: SILENT_COMMAND, port, timeout: 300 };

      outcome = await launchWebServer(fact, place, new PassThrough());

      expect(outcome.ok).toBe(false);
      expect(outcome).toHaveProperty('message', expect.stringContaining('300 ms'));
      expect(outcome.server).toBeDefined();
    });
  });

  describe('GIVEN a server without url and port that prints its wait pattern', (): void => {
    it('WHEN unprobed servers are allowed THEN it is ready with the captured env', async (): Promise<void> => {
      const port = await freePort();
      const stdout = { source: 'ready on (?<served_port>\\d+)', flags: '' };
      const wait = { stdout };
      const fact: WebServerFact = { command: `node static-server.mjs --port ${String(port)} --delay 300`, timeout: 3000, wait };
      const expectedEnv = { ['SERVED_PORT']: String(port) };

      outcome = await launchWebServer(fact, place, new PassThrough(), PLAIN);

      expect(outcome.ok).toBe(true);
      expect(outcome).toHaveProperty('env', expectedEnv);
    });
  });

  describe('GIVEN a server without url and port that never prints its wait pattern', (): void => {
    it('WHEN unprobed servers are allowed THEN it times out and the server is handed back for stopping', async (): Promise<void> => {
      const fact: WebServerFact = { command: SILENT_COMMAND, timeout: 300, wait: NEVER_PRINTED };

      outcome = await launchWebServer(fact, place, new PassThrough(), PLAIN);

      expect(outcome.ok).toBe(false);
      expect(outcome).toHaveProperty('message', expect.stringContaining('300 ms'));
      expect(outcome.server).toBeDefined();
    });
  });

  describe('GIVEN a server without url, port and wait pattern', (): void => {
    const fact: WebServerFact = { command: SILENT_COMMAND, timeout: 300 };

    it('WHEN unprobed servers are allowed THEN it is ready with an empty env', async (): Promise<void> => {
      outcome = await launchWebServer(fact, place, new PassThrough(), PLAIN);

      expect(outcome.ok).toBe(true);
      expect(outcome).toHaveProperty('env', {});
    });

    it('WHEN the options are left out THEN it times out', async (): Promise<void> => {
      outcome = await launchWebServer(fact, place, new PassThrough());

      expect(outcome.ok).toBe(false);
      expect(outcome).toHaveProperty('message', expect.stringContaining('300 ms'));
    });
  });

  describe('GIVEN a server with a url and a wait pattern', (): void => {
    it('WHEN only the url answers THEN it times out', async (): Promise<void> => {
      const port = await freePort();
      const url = `http://127.0.0.1:${String(port)}/index.html`;
      const fact: WebServerFact = {
        command: `node static-server.mjs --port ${String(port)}`,
        timeout: 1500,
        url,
        wait: NEVER_PRINTED
      };

      outcome = await launchWebServer(fact, place, new PassThrough(), PLAIN);

      expect(outcome.ok).toBe(false);
      expect(outcome).toHaveProperty('message', expect.stringContaining('1500 ms'));
      expect(outcome).toHaveProperty('logTail', expect.stringContaining('ready on'));
    });

    it('WHEN only the pattern matches THEN it times out', async (): Promise<void> => {
      const [port = 0, unservedPort = 0] = await freePorts(2);
      const url = `http://127.0.0.1:${String(unservedPort)}/index.html`;
      const stdout = { source: 'ready on', flags: '' };
      const wait = { stdout };
      const fact: WebServerFact = { command: `node static-server.mjs --port ${String(port)}`, timeout: 1500, url, wait };

      outcome = await launchWebServer(fact, place, new PassThrough(), PLAIN);

      expect(outcome.ok).toBe(false);
      expect(outcome).toHaveProperty('message', expect.stringContaining('1500 ms'));
      expect(outcome).toHaveProperty('logTail', expect.stringContaining('ready on'));
    });
  });

  describe('GIVEN an onSpawn callback and a server that is slow to start', (): void => {
    it('WHEN it is launched THEN the callback gets the server once, before the launch settles', async (): Promise<void> => {
      const port = await freePort();
      const onSpawn = vi.fn<(server: RunningServer) => void>();
      const fact: WebServerFact = { command: `node static-server.mjs --port ${String(port)} --delay 300`, port };
      let isSettled = false;

      const launching = launchWebServer(fact, place, new PassThrough(), { ...PLAIN, onSpawn });
      const settled = launching.then((): void => void (isSettled = true));

      await vi.waitFor((): void => expect(onSpawn).toHaveBeenCalled());

      const wasSettledAtSpawn = isSettled;

      outcome = await launching;
      await settled;

      expect(wasSettledAtSpawn).toBe(false);
      expect(onSpawn).toHaveBeenCalledExactlyOnceWith(outcome.server);
    });
  });
});
