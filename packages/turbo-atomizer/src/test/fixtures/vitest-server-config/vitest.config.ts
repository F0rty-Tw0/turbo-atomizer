import { defineConfig } from 'vitest/config';
import type { ViteUserConfig, ViteUserConfigExport } from 'vitest/config';

import type { WebServerOptions } from '../../../shared/atomizer/common/web-server.type.ts';
import { withAtomizer } from '../../../vitest.ts';

const port = process.env['ATOMIZER_FIXTURE_PORT'] ?? '0';
const secondPort = process.env['ATOMIZER_FIXTURE_PORT2'] ?? '0';
const kind = process.env['ATOMIZER_FIXTURE_SERVER'] ?? 'ok';
const form = process.env['ATOMIZER_FIXTURE_FORM'] ?? 'object';
const reuse = process.env['ATOMIZER_FIXTURE_REUSE'] === '1' ? { reuseExistingServer: true } : {};

// A config may change the env while it loads; the servers have to get the changed one.
if (kind === 'captured-env') process.env['ATOMIZER_FROM_CONFIG'] = 'set-by-config';

if (kind === 'throws') throw new Error('fixture config broke');

const url = `http://127.0.0.1:${port}/index.html`;
const secondUrl = `http://127.0.0.1:${secondPort}/index.html`;
const script = 'node ../../fixtures/server-config/static-server.mjs --starts-log .atomizer/starts.log';
const command = `${script} --port ${port}`;
const secondCommand = `${script} --port ${secondPort}`;
const quickKill = { signal: 'SIGTERM', timeout: 500 } as const;
/** Longer than any case waits. */
const slowKill = { signal: 'SIGTERM', timeout: 60_000 } as const;
const failing = `node -e "console.error('fixture server failed'); process.exit(1)"`;
const needsFirstSteps = [
  `require('node:fs').appendFileSync('.atomizer/starts.log', process.pid + '\\n')`,
  `fetch('${url}').then(() => { console.log('first is up'); setInterval(() => {}, 1000); }, () => process.exit(1))`
];
const needsFirst = `node -e "${needsFirstSteps.join('; ')}"`;
const portWait = { stdout: /ready on (?<served_port>\d+)/ };

const ok: WebServerOptions = { command, url, ...reuse };
const capturedEnv: WebServerOptions = {
  command: `node echo-env-server.mjs --port ${port}`,
  port: Number(port),
  wait: { stdout: /from=(?<from_config>\S+)/ }
};
const servers: Record<string, WebServerOptions | WebServerOptions[]> = {
  'captured-env': capturedEnv,
  exit1: { command: failing, url },
  none: { command },
  ok,
  'second-fails': [ok, { command: failing, url: secondUrl }],
  slow: { command: `${command} --delay 10000`, url },
  'slow-stop': { command: `${command} --ignore-sigterm`, gracefulShutdown: slowKill, url },
  stubborn: { command: `${command} --ignore-sigterm`, gracefulShutdown: quickKill, url },
  two: [
    { command: `${command} --delay 500`, url },
    { command: needsFirst, wait: { stdout: /first is up/ } }
  ],
  'src-cwd': {
    command: `node ../../../fixtures/server-config/static-server.mjs --starts-log ../.atomizer/starts.log --port ${port}`,
    cwd: 'src',
    url
  },
  'url-wait': { command, url, wait: portWait },
  'wait-only': { command: `${command} --delay 300`, wait: portWait }
};

const config: ViteUserConfig = { test: { testTimeout: 30_000 } };
const projects = [
  { extends: true as const, test: { name: 'one' } },
  { extends: true as const, test: { name: 'two' } }
];
/** As in a root config that lists packages: each project starts its own server. */
const ownServers = [
  withAtomizer(
    { test: { ...config.test, name: 'one' } },
    { webServer: { command: `${command} --ignore-sigterm`, gracefulShutdown: quickKill, url } }
  ),
  withAtomizer({ test: { ...config.test, name: 'two' } }, { webServer: { command: secondCommand, url: secondUrl } })
];
const forms: Record<string, ViteUserConfigExport> = {
  'async-function': async () => config,
  function: () => config,
  object: defineConfig(config),
  'own-servers': { test: { projects: ownServers } },
  projects: { test: { ...config.test, projects } },
  promise: Promise.resolve(config)
};

const webServer = form === 'own-servers' ? [] : servers[kind];

export default withAtomizer(forms[form] ?? config, { webServer });
