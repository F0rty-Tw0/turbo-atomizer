import { writeFileSync } from 'node:fs';

import { test } from 'vitest';

test('never ends', { timeout: 60_000 }, async () => {
  writeFileSync('started', '');
  await new Promise(() => {});
});
