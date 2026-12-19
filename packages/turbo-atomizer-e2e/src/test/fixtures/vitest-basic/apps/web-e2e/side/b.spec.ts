import { expect, it } from 'vitest';

import { heading } from '../support/app.ts';

it('b in side', async (): Promise<void> => {
  const text = await heading();

  expect(text).toBe('Atomizer fixture');
});
