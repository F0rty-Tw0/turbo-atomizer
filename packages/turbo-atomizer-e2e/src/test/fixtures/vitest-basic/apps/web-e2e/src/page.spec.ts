import { expect, it } from 'vitest';

import { heading } from '../support/app.ts';

it('page heading', async (): Promise<void> => {
  const text = await heading();

  await expect(text).toMatchFileSnapshot('./__snapshots__/heading.txt');
});
