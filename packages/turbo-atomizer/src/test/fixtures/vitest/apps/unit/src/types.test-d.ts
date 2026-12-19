import { expectTypeOf, test } from 'vitest';

test('types', () => {
  expectTypeOf(1).toBeNumber();
});
