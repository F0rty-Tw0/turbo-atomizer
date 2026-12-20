import { spawn } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { setTimeout as sleep } from 'node:timers/promises';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SpecListing } from '../../shared/playwright/common/spec-listing.type.ts';
import { RunnerListException } from '../../shared/runner/common/runner-list.exception.ts';
import type { Runner } from '../../shared/runner/common/runner.type.ts';
import { PLAYWRIGHT_RUNNER_STUB } from '../../shared/runner/test/stubs/runner.stub.ts';
import type { FixtureCopy } from '../../test/common/fixture-copy.type.ts';
import { copyFixture } from '../../test/utils/fixture-copy.spec.util.ts';
import type { RunningServer, StartOutcome, WebServersStart } from '../common/server.type.ts';
import { stopServer } from '../data-access/server.process.ts';
import { WEB_SERVER_FACT_STUB } from '../test/stubs/web-server.stub.ts';
import { freePorts } from '../test/utils/static-server.spec.util.ts';
import { startWebServers, stopWebServers } from './web-servers.ts';

const START_TIMEOUT_MS = 30_000;
const SLOW_STOP_MS = 200;
const STOP_ERROR = 'child error while stopping';

vi.mock(import('../data-access/server.process.ts'), async (importOriginal) => {
  const actual = await importOriginal();
  const stopSpy = vi.fn(actual.stopServer);
  const mocked: typeof actual = { ...actual, stopServer: stopSpy };

  return mocked;
});

/** A server whose child has nothing to do, for cases where `stopServer` is replaced. */
const idleServer = (): RunningServer => {
  const child = spawn(process.execPath, ['-e', ''], { stdio: ['ignore', 'pipe', 'pipe'] });
  const server: RunningServer = { child, fact: WEB_SERVER_FACT_STUB };

  return server;
};

const startsOf = async (packageDir: string): Promise<string> => {
  return readFile(join(packageDir, '.atomizer/starts.log'), 'utf8').catch((): string => '');
};

describe('FEATURE: web servers', (): void => {
  let copy: FixtureCopy;
  let outcome: StartOutcome | undefined;

  const startOf = (configFile: string, runner: Runner = PLAYWRIGHT_RUNNER_STUB): WebServersStart => {
    const onSpawn = (): void => undefined;
    const start: WebServersStart = { configFile, log: new PassThrough(), onSpawn, packageDir: copy.directory, runner };

    return start;
  };

  beforeEach(async (): Promise<void> => {
    copy = await copyFixture('server-config');
    await mkdir(join(copy.directory, '.atomizer'));
    outcome = undefined;

    const [port, secondPort] = await freePorts(2);

    vi.stubEnv('ATOMIZER_FIXTURE_PORT', String(port));
    vi.stubEnv('ATOMIZER_FIXTURE_PORT2', String(secondPort));
  });

  afterEach(async (): Promise<void> => {
    vi.unstubAllEnvs();

    if (outcome !== undefined) await stopWebServers(outcome.servers);

    await copy.dispose();
  });

  describe('GIVEN a webServer with neither url nor port', (): void => {
    it(
      'WHEN the servers start THEN they fail before anything is spawned',
      async (): Promise<void> => {
        vi.stubEnv('ATOMIZER_FIXTURE_SERVER', 'no-url');

        outcome = await startWebServers(startOf('playwright.config.ts'));

        expect(outcome.ok).toBe(false);
        expect(outcome).toHaveProperty('message', expect.stringContaining('neither url nor port'));
        expect(outcome.servers).toStrictEqual([]);
        await expect(startsOf(copy.directory)).resolves.toBe('');
      },
      START_TIMEOUT_MS
    );
  });

  describe('GIVEN an array of two webServers, the second with a wait pattern', (): void => {
    it(
      'WHEN the servers start THEN both run and the captured group is in env',
      async (): Promise<void> => {
        vi.stubEnv('ATOMIZER_FIXTURE_SERVER', 'array');

        outcome = await startWebServers(startOf('playwright.config.ts'));

        const starts = await startsOf(copy.directory);
        const expectedEnv = { ['SECOND_PORT']: process.env['ATOMIZER_FIXTURE_PORT2'] };

        expect(outcome.ok).toBe(true);
        expect(outcome).toHaveProperty('env', expectedEnv);
        expect(outcome.servers).toHaveLength(2);
        expect(starts.trim().split('\n')).toHaveLength(2);
      },
      START_TIMEOUT_MS
    );
  });

  describe('GIVEN a webServer that prints a variable of its env', (): void => {
    it(
      'WHEN the servers start THEN the server got the variable from the env of the caller',
      async (): Promise<void> => {
        vi.stubEnv('ATOMIZER_FIXTURE_SERVER', 'mark');
        vi.stubEnv('ATOMIZER_FIXTURE_MARK', 'from-caller');

        outcome = await startWebServers(startOf('playwright.config.ts'));

        expect(outcome).toHaveProperty('env', { ['SERVER_MARK']: 'from-caller' });
      },
      START_TIMEOUT_MS
    );
  });

  describe('GIVEN two servers whose first stop rejects while the second is slow', (): void => {
    let events: string[];

    beforeEach((): void => {
      events = [];
      vi.mocked(stopServer).mockRejectedValueOnce(new Error(STOP_ERROR));
      vi.mocked(stopServer).mockImplementationOnce(async (): Promise<void> => {
        await sleep(SLOW_STOP_MS);
        events.push('slow server stopped');
      });
    });

    it('WHEN they are stopped THEN the stop rejects only after the slow server has stopped', async (): Promise<void> => {
      const stopping = stopWebServers([idleServer(), idleServer()]);

      await stopping.catch((): number => events.push('stop rejected'));

      expect(events).toStrictEqual(['slow server stopped', 'stop rejected']);
    });

    it('WHEN they are stopped THEN the rejection names the failed stop', async (): Promise<void> => {
      const stopping = stopWebServers([idleServer(), idleServer()]);

      await expect(stopping).rejects.toThrow(STOP_ERROR);
    });
  });

  describe('GIVEN a Playwright config that cannot be listed', (): void => {
    it(
      'WHEN the servers start THEN they fail with the listing error',
      async (): Promise<void> => {
        outcome = await startWebServers(startOf('missing.config.ts'));

        expect(outcome.ok).toBe(false);
        expect(outcome).toHaveProperty('message', expect.stringContaining('playwright test --list failed'));
      },
      START_TIMEOUT_MS
    );
  });

  describe('GIVEN a runner whose describe rejects with a RunnerListException', (): void => {
    it('WHEN the servers start THEN they fail with the first message line and the stderr tail', async (): Promise<void> => {
      const failure = new RunnerListException('listing failed\nmore detail', 'stderr tail');
      const describeFailing = async (): Promise<SpecListing> => Promise.reject(failure);
      const runner: Runner = { ...PLAYWRIGHT_RUNNER_STUB, describe: describeFailing };

      outcome = await startWebServers(startOf('any.config.ts', runner));

      expect(outcome).toStrictEqual({ ok: false, message: 'listing failed', logTail: 'stderr tail', servers: [] });
    });
  });
});
