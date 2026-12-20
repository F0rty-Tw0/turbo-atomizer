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

  describe('GIVEN a Playwright command, to which turbo appended a forwarded runner flag', (): void => {
    it('WHEN its config has a default Playwright name THEN reading the runner name throws', (): void => {
      const argv = ['tests/a.spec.ts', 'a.spec.ts', '--config=e2e/playwright.config.ts', '--atomizer-runner=vitest'];

      expect(() => runnerNameOf(argv)).toThrow('--atomizer-runner=vitest cannot be forwarded');
    });

    it('WHEN its config has a custom name and sync added the blob flag THEN reading the runner name throws', (): void => {
      const argv = ['tests/a.spec.ts', 'a.spec.ts', '--atomizer-blob', '--config=e2e.config.ts', '--atomizer-runner=vitest'];

      expect(() => runnerNameOf(argv)).toThrow('--atomizer-runner=vitest cannot be forwarded');
    });
  });

  describe('GIVEN a vitest command, to which turbo appended a forwarded Playwright config', (): void => {
    it('WHEN the runner name is read THEN it is vitest, whose own parser refuses the config', (): void => {
      const argv = ['a', 'a', '--config=vitest.config.ts', '--atomizer-runner=vitest', '--config=playwright.config.ts'];

      const name = runnerNameOf(argv);

      expect(name).toBe('vitest');
    });
  });

  describe('GIVEN a runner flag with an unknown name', (): void => {
    it('WHEN the runner name is read THEN it throws', (): void => {
      expect(() => runnerNameOf(['a', 'a', '--atomizer-runner=mocha'])).toThrow('Invalid option: expected one of');
    });
  });
});
