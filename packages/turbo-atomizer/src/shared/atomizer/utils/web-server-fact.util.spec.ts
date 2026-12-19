import { describe, expect, it } from 'vitest';

import { toWebServerFact } from './web-server-fact.util.ts';
import type { WebServerOptions } from '../common/web-server.type.ts';

describe('FEATURE: web server fact', (): void => {
  describe('GIVEN a server with every field', (): void => {
    it('WHEN it is mapped THEN the fields are kept and each pattern becomes its source and flags', (): void => {
      const env = { MODE: 'test' };
      const gracefulShutdown: WebServerOptions['gracefulShutdown'] = { signal: 'SIGINT', timeout: 500 };
      const wait = { stderr: /listening/, stdout: /ready on (?<PORT>\d+)/i };
      const server: WebServerOptions = {
        command: 'pnpm start',
        cwd: '../web',
        env,
        gracefulShutdown,
        ignoreHTTPSErrors: true,
        port: 3000,
        reuseExistingServer: true,
        timeout: 60_000,
        url: 'http://localhost:3000',
        wait
      };
      const stderr = { flags: '', source: 'listening' };
      const stdout = { flags: 'i', source: 'ready on (?<PORT>\\d+)' };

      const waitFact = { stderr, stdout };

      const fact = toWebServerFact(server);

      expect(fact).toStrictEqual({
        command: 'pnpm start',
        cwd: '../web',
        env,
        gracefulShutdown,
        ignoreHTTPSErrors: true,
        port: 3000,
        timeout: 60_000,
        url: 'http://localhost:3000',
        wait: waitFact
      });
    });
  });

  describe('GIVEN a server with only a command', (): void => {
    it('WHEN it is mapped THEN there is no wait', (): void => {
      const fact = toWebServerFact({ command: 'pnpm start' });

      expect(fact.command).toBe('pnpm start');
      expect(fact.wait).toBeUndefined();
    });
  });
});
