import { describe, expect, it } from 'vitest';

import { errorMessageOf } from './error-message.util.ts';

describe('FEATURE: error message', (): void => {
  describe('GIVEN a caught Error', (): void => {
    it('WHEN its message is read THEN it has no "Error: " in front', (): void => {
      const message = errorMessageOf(new TypeError('boom'));

      expect(message).toBe('boom');
    });
  });

  describe('GIVEN an error that went through JSON, such as one in a vitest blob', (): void => {
    it('WHEN its message is read THEN it is the message field', (): void => {
      const message = errorMessageOf({ message: 'boom', name: 'TypeError' });

      expect(message).toBe('boom');
    });

    it.each([
      [42, '42'],
      [null, 'null'],
      [{ code: 5 }, '{ code: 5 }']
    ])('WHEN its message field is %j THEN it is that value as text', (value, text): void => {
      const message = errorMessageOf({ message: value, type: 'Unhandled Rejection' });

      expect(message).toBe(text);
    });
  });

  describe('GIVEN a caught value that is not an Error', (): void => {
    it('WHEN its message is read THEN it is the value as text', (): void => {
      const message = errorMessageOf('boom');

      expect(message).toBe('boom');
    });

    it('WHEN it is an object without a message THEN its fields are shown', (): void => {
      const message = errorMessageOf({ type: 'Unhandled Rejection' });

      expect(message).toBe("{ type: 'Unhandled Rejection' }");
    });
  });
});
