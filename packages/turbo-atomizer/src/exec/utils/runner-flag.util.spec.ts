import { describe, expect, it } from 'vitest';

import { runnerNameOf } from './runner-flag.util.ts';

describe('FEATURE: runner flag', (): void => {
  describe('GIVEN argv without the runner flag', (): void => {
    it('WHEN the runner name is read THEN it is playwright', (): void => {
      const name = runnerNameOf(['tests/a.spec.ts', 'a.spec.ts', '--config=playwright.config.ts']);

      expect(name).toBe('playwright');
    });
  });

  describe('GIVEN argv with the runner flag', (): void => {
    it('WHEN the runner name is read THEN it is the value of the flag', (): void => {
      const name = runnerNameOf(['src/a.spec.ts', 'src/a.spec.ts', '--atomizer-runner=vitest']);

      expect(name).toBe('vitest');
    });
  });

  describe('GIVEN argv with two runner flags', (): void => {
    it('WHEN the runner name is read THEN the first flag wins', (): void => {
      const name = runnerNameOf(['a', 'a', '--atomizer-runner=vitest', '--atomizer-runner=playwright']);

      expect(name).toBe('vitest');
    });
  });

  describe('GIVEN a runner flag with an unknown name', (): void => {
    it('WHEN the runner name is read THEN it throws', (): void => {
      expect(() => runnerNameOf(['a', 'a', '--atomizer-runner=mocha'])).toThrow();
    });
  });
});
