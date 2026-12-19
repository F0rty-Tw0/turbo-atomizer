import { expect, test } from 'vitest';

let tries = 0;

test('settles', { retry: 2 }, () => {
  tries += 1;
  expect(tries).toBe(2);
});
