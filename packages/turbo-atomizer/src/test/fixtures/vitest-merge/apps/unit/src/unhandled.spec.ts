import { test } from 'vitest';

test('passes, but leaves a rejected promise', async () => {
  void Promise.reject(new Error('boom unhandled'));
  await new Promise((resolve) => setTimeout(resolve, 50));
});
