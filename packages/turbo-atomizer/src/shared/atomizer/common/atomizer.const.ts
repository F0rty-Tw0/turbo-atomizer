export const ATOMIZER_CONFIG_FILE = 'turbo-atomizer.json';

/** `package.json` key that can hold the config instead of `turbo-atomizer.json`. */
export const ATOMIZER_PACKAGE_JSON_KEY = 'turbo-atomizer';

/** Key under which `withAtomizer` publishes its facts: in the Playwright config's `metadata`, in vitest's `test.provide`. */
export const ATOMIZER_METADATA_KEY = 'turbo-atomizer';

export const ATOMIZER_METADATA_VERSION = 1;

/** `1` in every Playwright or vitest process turbo-atomizer starts; turns `withAtomizer` on. */
export const TURBO_ATOMIZER_ENV = 'TURBO_ATOMIZER';

/** `1` only in the `--list` runs that read the config facts. */
export const TURBO_ATOMIZER_DESCRIBE_ENV = 'TURBO_ATOMIZER_DESCRIBE';

/** `1` when the described facts must include the environment, for the web servers. */
export const TURBO_ATOMIZER_SERVER_ENV_ENV = 'TURBO_ATOMIZER_SERVER_ENV';

/** File the counting reporter writes the number of selected tests to. */
export const TURBO_ATOMIZER_COUNT_FILE_ENV = 'TURBO_ATOMIZER_COUNT_FILE';

/** Extra Playwright args for every file task; listed in each file task's hashed `env` (spec §6.3). */
export const TURBO_ATOMIZER_ARGS_ENV = 'TURBO_ATOMIZER_ARGS';

export const DEFAULT_TASK = 'e2e-ci';

/** Per-package output dir; each file task writes to `.atomizer/<slug>/`. */
export const ATOMIZER_OUTPUT_DIR = '.atomizer';

export const DEFAULT_SPEC_GLOBS = ['**/*.{e2e,spec,test}.{ts,tsx,js,jsx,mts,cts,mjs,cjs}'];

export const DEFAULT_SNAPSHOT_GLOBS = ['**/*-snapshots/**'];

export const DEFAULT_VITEST_SNAPSHOT_GLOBS = ['**/__snapshots__/**/*.snap'];

export const DEFAULT_DEPENDS_ON = ['^build'];

/** How long the shared web servers stay up with no file task connected. */
export const DEFAULT_SERVER_IDLE_MS = 5000;

/** In search order; the first one is the default when the package has none. */
export const PLAYWRIGHT_CONFIG_FILES: [string, ...string[]] = [
  'playwright.config.ts',
  'playwright.config.js',
  'playwright.config.mts',
  'playwright.config.mjs',
  'playwright.config.cts',
  'playwright.config.cjs'
];

/** In search order; the first one is the default when the package has none. */
export const VITEST_CONFIG_FILES: [string, ...string[]] = [
  'vitest.config.ts',
  'vitest.config.mts',
  'vitest.config.cts',
  'vitest.config.js',
  'vitest.config.mjs',
  'vitest.config.cjs',
  'vite.config.ts',
  'vite.config.mts',
  'vite.config.cts',
  'vite.config.js',
  'vite.config.mjs',
  'vite.config.cjs'
];

/** Suffix of the aggregate task: `<task>--all`. */
export const ALL_TASK_SUFFIX = '--all';

/** Tag on the generated package's turbo.json; part of the Console contract. */
export const ATOMIZER_DEFINITIONS_TAG = 'atomizer:definitions';

/** Tag on every carrier task; part of the Console contract (spec §9). */
export const ATOMIZER_CARRIER_TAG = 'atomizer:carrier';

/** Tag on live (uncached-pattern) file tasks; part of the Console contract. */
export const ATOMIZER_LIVE_TAG = 'atomizer:live';

/** Prefix of the per-group file-task tag `atomizer:<task>`; part of the Console contract (spec §9). */
export const ATOMIZER_TASK_TAG_PREFIX = 'atomizer:';

/** exec flag: add a blob reporter because the config has none (spec §6.2 step 5). */
export const ATOMIZER_BLOB_FLAG = '--atomizer-blob';

/** exec flag: the runner of the file task, `--atomizer-runner=<name>`; left out for Playwright. */
export const ATOMIZER_RUNNER_FLAG_PREFIX = '--atomizer-runner=';

/** Playwright flag `sync` adds to the generated command when `failOnFlaky` is set; exec accepts it there. */
export const FAIL_ON_FLAKY_FLAG = '--fail-on-flaky-tests';

/** Carrier task name infix: `<task>-src--<task path>`; file tasks always start `<task>--` (spec §4). */
export const CARRIER_TASK_INFIX = '-src--';
