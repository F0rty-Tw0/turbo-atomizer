import { describe, expect, it } from 'vitest';

import { parsePlaywrightExecArgs } from './playwright-exec-args.util.ts';

const REPORTER_PATH = '/dist/count-reporter.cjs';
const TASK_ARGV = ['tests/a.spec.ts', 'a.spec.ts'];

describe('FEATURE: Playwright exec args', (): void => {
  describe('GIVEN argv with the fixed config and flaky flags, and env args', (): void => {
    const argv = [...TASK_ARGV, '--config=pw.ts', '--fail-on-flaky-tests'];

    it('WHEN the args are parsed THEN the runner args hold both, with the flaky flag read into failOnFlaky', (): void => {
      const args = parsePlaywrightExecArgs(REPORTER_PATH, argv, ['--workers=2']);

      expect(args.runnerArgs).toStrictEqual(['--config=pw.ts', '--fail-on-flaky-tests', '--workers=2']);
      expect(args.failOnFlaky).toBe(true);
      expect(args).not.toHaveProperty('playwrightArgs');
    });
  });

  describe('GIVEN argv without the flaky flag', (): void => {
    it('WHEN the args are parsed THEN failOnFlaky is false', (): void => {
      const args = parsePlaywrightExecArgs(REPORTER_PATH, TASK_ARGV, []);

      expect(args.failOnFlaky).toBe(false);
    });
  });

  describe('GIVEN a counting reporter path that contains a comma', (): void => {
    it('WHEN the args are parsed THEN it throws an error that names the path and the cause', (): void => {
      expect(() => parsePlaywrightExecArgs('/a,b/count-reporter.cjs', TASK_ARGV, [])).toThrow(
        '/a,b/count-reporter.cjs contains a comma'
      );
    });
  });
});
