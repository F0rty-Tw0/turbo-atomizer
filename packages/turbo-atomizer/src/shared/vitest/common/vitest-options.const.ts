import { ATOMIZER_RUNNER_FLAG_PREFIX } from '../../atomizer/common/atomizer.const.ts';

/** Ends the command sync generates; exec reads the args after it as the user's. */
export const VITEST_RUNNER_FLAG = `${ATOMIZER_RUNNER_FLAG_PREFIX}vitest`;

export const VITEST_REPORTER_OPTION = '--reporter';

/** vitest options a file task accepts, whose value is the next arg or follows `=`. */
export const VITEST_VALUE_OPTIONS = [
  '-t',
  '--testNamePattern',
  '--project',
  '--retry',
  '--testTimeout',
  '--hookTimeout',
  '--maxWorkers',
  '--bail',
  VITEST_REPORTER_OPTION
];

/** vitest options a file task accepts, whose value can be left out. */
export const VITEST_UPDATE_OPTIONS = ['-u', '--update'];

/** The only values `--update` takes here; vitest itself would take any word, a file name too. */
export const VITEST_UPDATE_MODES = ['all', 'new', 'none'];

/** Options that can leave a spec with no test on purpose, so the zero-test guard lets the run pass. */
export const VITEST_FILTER_OPTIONS = ['-t', '--testNamePattern', '--project'];

/** vitest throws on any other option given twice, but only after the web servers are up. */
export const VITEST_REPEATABLE_OPTIONS = ['--project', VITEST_REPORTER_OPTION];

/** Short names, so both spellings count as one option. */
export const VITEST_OPTION_ALIASES: Partial<Record<string, string>> = {
  '-t': '--testNamePattern',
  '-u': '--update'
};
