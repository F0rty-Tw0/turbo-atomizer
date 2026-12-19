import { expect, it } from 'vitest';

it('toggle', (): void => {
  expect(process.env['ATOMIZER_E2E_FAIL']).not.toBe('1');
});
