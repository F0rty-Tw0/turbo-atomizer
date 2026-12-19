import { describe, expect, it, vi } from 'vitest';

import { failExec } from './exec-failure.ts';

describe('FEATURE: exec failure', (): void => {
  describe('GIVEN a message', (): void => {
    it('WHEN exec fails with it THEN stderr names exec and the exit code is 1', (): void => {
      const spy = vi.spyOn(process.stderr, 'write').mockReturnValue(true);

      const exitCode = failExec('no tests selected');
      const { calls } = spy.mock;

      spy.mockRestore();

      expect(exitCode).toBe(1);
      expect(calls).toStrictEqual([['turbo-atomizer exec: no tests selected\n']]);
    });
  });
});
