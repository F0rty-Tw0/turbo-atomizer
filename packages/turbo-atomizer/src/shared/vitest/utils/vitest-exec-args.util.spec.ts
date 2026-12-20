import { describe, expect, it } from 'vitest';

import type { RunnerExecArgs } from '../../runner/common/runner.type.ts';
import { parseVitestExecArgs } from './vitest-exec-args.util.ts';

type AcceptedCase = [args: string[], hasFilter: boolean];

type RejectedCase = [args: string[], message: string];

const HEAD = ['src/a.spec.ts', 'src/a.spec.ts', '--config=vitest.config.ts'];
const END = '--atomizer-runner=vitest';

const ACCEPTED_CASES: AcceptedCase[] = [
  [['-t', 'a b'], true],
  [['-t=foo'], true],
  [['--testNamePattern=-x=y'], true],
  [['--project', 'one', '--project=two'], true],
  [['--retry', '2'], false],
  [['--testTimeout=100'], false],
  [['--hookTimeout', '100'], false],
  [['--maxWorkers', '50%'], false],
  [['--bail', '1'], false],
  [['-u'], false],
  [['--update'], false],
  [['-u', 'new'], false],
  [['-u', 'all'], false],
  [['--update=none'], false],
  [['-u', '--bail=1'], false]
];

const NOT_ACCEPTED_CASES: RejectedCase[] = [
  [['--grep', '@smoke'], '"--grep" is not accepted for vitest; use one of: -t, --testNamePattern, '],
  [['--nonsense'], '"--nonsense" is not accepted'],
  [['src/b.spec.ts'], '"src/b.spec.ts" is not accepted'],
  [['src/b=1.spec.ts'], '"src/b=1.spec.ts" is not accepted'],
  [['--test-name-pattern', 'x'], '"--test-name-pattern" is not accepted'],
  [['-tfoo'], '"-tfoo" is not accepted'],
  [['--retry.count=2'], '"--retry.count" is not accepted'],
  [['--'], '"--" is not accepted'],
  [['-u', 'zzz'], '"zzz" is not accepted'],
  [['--update=zzz'], '"--update=zzz" is not accepted'],
  [['--config=other.config.ts'], '"--config" is not accepted'],
  [['--atomizer-runner=vitest'], '"--atomizer-runner" is not accepted'],
  // HEAD has no --fail-on-flaky-tests, so only its place after END tells it from the generated one.
  [['--fail-on-flaky-tests'], '"--fail-on-flaky-tests" is not accepted']
];

const VALUE_CASES: RejectedCase[] = [
  [['-t'], '"-t" needs a value'],
  [['-t', ''], '"-t" needs a value'],
  [['-t', '--bail=1'], '"-t" needs a value'],
  [['--project='], '"--project" needs a value'],
  [['--reporter'], '"--reporter" needs a value']
];

const REPEATED_CASES: RejectedCase[] = [
  [['-t', 'a', '--testNamePattern', 'b'], '"--testNamePattern" is given twice'],
  [['-u', '--update'], '"--update" is given twice'],
  [['--bail=1', '--bail=2'], '"--bail" is given twice']
];

const REJECTED_CASES = [...NOT_ACCEPTED_CASES, ...VALUE_CASES, ...REPEATED_CASES];

const INCOMPLETE_ARGVS = [[], [END], ['src/a.spec.ts', END], HEAD];

const parseUser = (args: string[]): RunnerExecArgs => {
  return parseVitestExecArgs([...HEAD, END, ...args], []);
};

describe('FEATURE: vitest exec args', () => {
  describe('GIVEN a generated command', () => {
    it('WHEN only generated flags are given THEN they become fields', () => {
      const execArgs = parseVitestExecArgs([...HEAD, '--fail-on-flaky-tests', END], []);

      expect(execArgs).toStrictEqual({
        configFile: 'vitest.config.ts',
        failOnFlaky: true,
        forwardedReporters: [],
        hasFilter: false,
        listLine: 'src/a.spec.ts',
        needsBlob: false,
        runnerArgs: [],
        taskPath: 'src/a.spec.ts'
      });
    });

    it('WHEN the flaky flag is left out THEN failOnFlaky is off', () => {
      const execArgs = parseUser([]);

      expect(execArgs.failOnFlaky).toBe(false);
    });

    it('WHEN the config flag is left out THEN configFile is undefined', () => {
      const execArgs = parseVitestExecArgs(['src/a.spec.ts', 'src/a.spec.ts', END], []);

      expect(execArgs.configFile).toBeUndefined();
    });

    it.each(INCOMPLETE_ARGVS.map((argv) => [argv]))('WHEN argv is only %j THEN it fails and names what exec needs', (argv) => {
      expect(() => parseVitestExecArgs(argv, [])).toThrow('exec needs <task path> <list line>');
    });
  });

  describe('GIVEN args from the user', () => {
    it('WHEN env args and forwarded args are given THEN env args come first', () => {
      const execArgs = parseVitestExecArgs([...HEAD, END, '--bail=1'], ['--retry', '2']);

      expect(execArgs.runnerArgs).toStrictEqual(['--retry', '2', '--bail=1']);
    });

    it('WHEN an option is given both in the env and after the command THEN it fails with given twice', () => {
      expect(() => parseVitestExecArgs([...HEAD, END, '--bail=2'], ['--bail=1'])).toThrow('"--bail" is given twice');
    });

    it('WHEN reporters are given THEN they leave runnerArgs', () => {
      const execArgs = parseUser(['--reporter', 'json', '--reporter=./r.ts']);

      expect(execArgs).toMatchObject({ forwardedReporters: ['json', './r.ts'], runnerArgs: [] });
    });

    it.each(ACCEPTED_CASES)('WHEN the user passes %j THEN it is kept and hasFilter is %s', (args, hasFilter) => {
      const execArgs = parseUser(args);

      expect(execArgs).toMatchObject({ hasFilter, runnerArgs: args });
    });

    it.each(REJECTED_CASES)('WHEN %j is forwarded THEN it fails with %s', (args, message) => {
      expect(() => parseUser(args)).toThrow(message);
    });

    it.each(REJECTED_CASES)('WHEN %j comes from the env THEN it fails with %s', (args, message) => {
      expect(() => parseVitestExecArgs([...HEAD, END], args)).toThrow(message);
    });
  });
});
