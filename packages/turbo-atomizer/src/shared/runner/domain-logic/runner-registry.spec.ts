import { describe, expect, it } from 'vitest';

import { RUNNER_ENTRIES_STUB } from '../test/stubs/runner.stub.ts';
import { getRunner } from './runner-registry.ts';

describe('FEATURE: runner registry', (): void => {
  describe('GIVEN the runner name playwright', (): void => {
    it('WHEN the runner is looked up THEN the Playwright runner is returned', (): void => {
      const runner = getRunner('playwright', RUNNER_ENTRIES_STUB);

      expect(runner.name).toBe('playwright');
    });
  });

  describe('GIVEN the runner name vitest', (): void => {
    it('WHEN the runner is looked up THEN the vitest runner is returned', (): void => {
      const runner = getRunner('vitest', RUNNER_ENTRIES_STUB);

      expect(runner.name).toBe('vitest');
    });
  });
});
