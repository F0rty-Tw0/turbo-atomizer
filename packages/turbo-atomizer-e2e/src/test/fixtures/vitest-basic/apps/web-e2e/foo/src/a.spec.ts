import { expect, it } from 'vitest';

import { heading } from '../../support/app.ts';

it('a in foo', async (): Promise<void> => {
  const text = await heading();

  expect(text).toBe('Atomizer fixture');
});
