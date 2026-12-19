import { defineConfig } from '@playwright/test';
import type { PlaywrightTestConfig } from '@playwright/test';

import { withAtomizer } from '../../../playwright.ts';

type WebServerConfig = NonNullable<PlaywrightTestConfig['webServer']>;

const port = process.env['ATOMIZER_FIXTURE_PORT'] ?? '0';
const secondPort = process.env['ATOMIZER_FIXTURE_PORT2'] ?? '0';
const kind = process.env['ATOMIZER_FIXTURE_SERVER'] ?? 'ok';
const url = `http://127.0.0.1:${port}/index.html`;
const startsLog = '.atomizer/starts.log';

const ok = { command: `node static-server.mjs --port ${port} --delay 300 --starts-log ${startsLog}`, url };
const exit1 = { command: `node -e "console.error('fixture server failed'); process.exit(1)"`, url };
const noUrl = { command: ok.command };
const secondWait = { stdout: /ready on (?<second_port>\d+)/ };
const second = {
  command: `node static-server.mjs --port ${secondPort} --starts-log ${startsLog}`,
  port: Number(secondPort),
  wait: secondWait
};

const markWait = { stdout: /mark (?<server_mark>\S+)/ };
const mark = { command: `node -e "console.log('mark ' + process.env.ATOMIZER_FIXTURE_MARK)" && ${ok.command}`, url, wait: markWait };

const slowStop = { command: `${ok.command} --slow-stop-log .atomizer/stops.log`, url };
const longKill = { signal: 'SIGTERM', timeout: 7000 } as const;
const longStop = { command: `${slowStop.command} --ignore-sigterm`, gracefulShutdown: longKill, url };
// No platform can spawn a process with a NUL in its env: `spawn` throws.
const unspawnable = { ...second, env: { BROKEN: 'a\0b' } };

const servers: Record<string, WebServerConfig> = {
  ok,
  exit1,
  'no-url': noUrl,
  array: [ok, second],
  mark,
  'second-throws': [ok, unspawnable],
  'long-stop': longStop,
  'slow-stop': slowStop,
  'slow-stop-and-quick': [slowStop, second]
};

export default withAtomizer(
  defineConfig({
    testDir: './tests',
    webServer: servers[kind]
  })
);
