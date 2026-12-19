import { describe, expect, it } from 'vitest';

import { errorMessageOf } from './error-message.util.ts';

describe('FEATURE: error message', (): void => {
  describe('GIVEN a caught Error', (): void => {
    it('WHEN its message is read THEN it has no "Error: " in front', (): void => {
      const message = errorMessageOf(new TypeError('boom'));

      expect(message).toBe('boom');
    });
  });

  describe('GIVEN a caught value that is not an Error', (): void => {
    it('WHEN its message is read THEN it is the value as text', (): void => {
      const message = errorMessageOf('boom');

      expect(message).toBe('boom');
    });
  });
});
