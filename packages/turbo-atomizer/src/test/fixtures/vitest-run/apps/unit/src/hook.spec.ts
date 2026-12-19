import { afterAll, expect, test } from 'vitest';

afterAll(() => {
  throw new Error('boom hook');
});

test('passes', () => {
  expect(1).toBe(1);
});
