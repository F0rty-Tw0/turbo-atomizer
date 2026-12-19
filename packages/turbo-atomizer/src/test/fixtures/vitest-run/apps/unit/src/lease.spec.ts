import { expect, test } from 'vitest';

test('sees the lease', () => {
  expect(process.env.LEASED).toBe('yes');
});
