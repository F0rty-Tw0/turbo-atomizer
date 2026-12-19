import { describe, expect, it } from 'vitest';

import { getRunner } from './runner-registry.ts';
import { RUNNER_ENTRIES_STUB } from '../test/stubs/runner.stub.ts';

describe('FEATURE: runner registry', (): void => {
  describe('GIVEN the runner name playwright', (): void => {
    it('WHEN the runner is looked up THEN the Playwright runner is returned', (): void => {
      const runner = getRunner('playwright', RUNNER_ENTRIES_STUB);

      expect(runner.name).toBe('playwright');
    });
  });

  describe('GIVEN the runner name vitest, which has no runner yet', (): void => {
    it('WHEN the runner is looked up THEN it throws an error that names vitest', (): void => {
      expect(() => getRunner('vitest', RUNNER_ENTRIES_STUB)).toThrow('vitest');
    });
  });
});
