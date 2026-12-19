import { appendFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

import { expect, it } from 'vitest';

const port = process.env['ATOMIZER_FIXTURE_PORT'] ?? '0';
const kind = process.env['ATOMIZER_FIXTURE_SERVER'] ?? 'ok';

it('reaches the web server', async () => {
  appendFileSync('.atomizer/runs.log', `SERVED_PORT=${process.env['SERVED_PORT'] ?? ''}\n`);

  if (process.env['ATOMIZER_FIXTURE_HOLD'] === '1') await sleep(20_000);

  expect(process.env['ATOMIZER_FIXTURE_FAIL']).not.toBe('1');

  if (kind === 'none' || kind === 'wait-only') return;

  const response = await fetch(`http://127.0.0.1:${port}/index.html`);

  expect(response.status).toBe(200);
});
