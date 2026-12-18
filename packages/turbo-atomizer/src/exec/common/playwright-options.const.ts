export const ADD_REPORTER_OPTION = '--add-reporter';

export const CONFIG_OPTIONS = ['-c', '--config'];

/** Playwright options whose next arg is their value. */
export const VALUE_OPTIONS = [
  '--add-reporter',
  '--browser',
  '-c',
  '--config',
  '--global-timeout',
  '-g',
  '--grep',
  '-G',
  '--grep-invert',
  '--last-failed-file',
  '--max-failures',
  '--output',
  '--repeat-each',
  '--reporter',
  '--retries',
  '--run-agents',
  '--shard',
  '--test-list',
  '--test-list-invert',
  '--timeout',
  '--trace',
  '--tsconfig',
  '--ui-host',
  '--ui-port',
  '--update-source-method',
  '-j',
  '--workers'
];

/** Playwright options whose value can be left out. */
export const OPTIONAL_VALUE_OPTIONS = ['--debug', '--only-changed', '--shuffle', '-u', '--update-snapshots'];

/** Playwright options that take every following arg up to the next option. */
export const VARIADIC_OPTIONS = ['--project'];

/** Options that can leave a spec with no test on purpose, so the zero-test guard lets the run pass. */
export const FILTER_OPTIONS = ['-g', '--grep', '-G', '--grep-invert', '--project', '--last-failed', '--only-changed', '--shard'];
