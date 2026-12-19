import { defineConfig } from 'vitest/config';
import type { ViteUserConfig, ViteUserConfigExport } from 'vitest/config';

import type { WebServerOptions } from '../../../shared/atomizer/common/web-server.type.ts';
import { withAtomizer } from '../../../vitest.ts';

const port = process.env['ATOMIZER_FIXTURE_PORT'] ?? '0';
const secondPort = process.env['ATOMIZER_FIXTURE_PORT2'] ?? '0';
const kind = process.env['ATOMIZER_FIXTURE_SERVER'] ?? 'ok';
const form = process.env['ATOMIZER_FIXTURE_FORM'] ?? 'object';
const reuse = process.env['ATOMIZER_FIXTURE_REUSE'] === '1' ? { reuseExistingServer: true } : {};
const url = `http://127.0.0.1:${port}/index.html`;
const secondUrl = `http://127.0.0.1:${secondPort}/index.html`;
const command = `node ../../fixtures/server-config/static-server.mjs --port ${port} --starts-log .atomizer/starts.log`;
const failing = `node -e "console.error('fixture server failed'); process.exit(1)"`;
const needsFirstSteps = [
  `require('node:fs').appendFileSync('.atomizer/starts.log', process.pid + '\\n')`,
  `fetch('${url}').then(() => { console.log('first is up'); setInterval(() => {}, 1000); }, () => process.exit(1))`
];
const needsFirst = `node -e "${needsFirstSteps.join('; ')}"`;
const portWait = { stdout: /ready on (?<served_port>\d+)/ };

const ok: WebServerOptions = { command, url, ...reuse };
const servers: Record<string, WebServerOptions | WebServerOptions[]> = {
  exit1: { command: failing, url },
  none: { command },
  ok,
  'second-fails': [ok, { command: failing, url: secondUrl }],
  slow: { command: `${command} --delay 10000`, url },
  stubborn: { command: `${command} --ignore-sigterm`, gracefulShutdown: { signal: 'SIGTERM', timeout: 500 }, url },
  two: [
    { command: `${command} --delay 500`, url },
    { command: needsFirst, wait: { stdout: /first is up/ } }
  ],
  'url-wait': { command, url, wait: portWait },
  'wait-only': { command: `${command} --delay 300`, wait: portWait }
};

const config: ViteUserConfig = { test: { testTimeout: 30_000 } };
const projects = [
  { extends: true as const, test: { name: 'one' } },
  { extends: true as const, test: { name: 'two' } }
];
const forms: Record<string, ViteUserConfigExport> = {
  'async-function': async () => config,
  function: () => config,
  object: defineConfig(config),
  projects: { test: { ...config.test, projects } },
  promise: Promise.resolve(config)
};

export default withAtomizer(forms[form] ?? config, { webServer: servers[kind] });
