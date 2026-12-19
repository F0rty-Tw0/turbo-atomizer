import { describe, expect, it, vi } from 'vitest';

import { failMerge } from './merge-failure.ts';

describe('FEATURE: merge failure', (): void => {
  describe('GIVEN a package dir and a message', (): void => {
    it('WHEN the merge fails THEN stderr names merge-reports and the package and the exit code is 1', (): void => {
      const spy = vi.spyOn(process.stderr, 'write').mockReturnValue(true);

      const exitCode = failMerge('/repo/apps/e2e', 'no blobs');
      const { calls } = spy.mock;

      spy.mockRestore();

      expect(exitCode).toBe(1);
      expect(calls).toStrictEqual([['turbo-atomizer merge-reports: /repo/apps/e2e: no blobs\n']]);
    });
  });
});
