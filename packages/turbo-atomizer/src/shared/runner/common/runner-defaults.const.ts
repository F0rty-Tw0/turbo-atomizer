import type { RunnerDefaults, RunnerName } from './runner.type.ts';
import {
  DEFAULT_SNAPSHOT_GLOBS,
  DEFAULT_VITEST_SNAPSHOT_GLOBS,
  PLAYWRIGHT_CONFIG_FILES,
  VITEST_CONFIG_FILES
} from '../../atomizer/common/atomizer.const.ts';

const PLAYWRIGHT_DEFAULTS: RunnerDefaults = {
  configField: 'playwrightConfig',
  configFiles: PLAYWRIGHT_CONFIG_FILES,
  label: 'Playwright',
  snapshotGlobs: DEFAULT_SNAPSHOT_GLOBS
};

const VITEST_DEFAULTS: RunnerDefaults = {
  configField: 'vitestConfig',
  configFiles: VITEST_CONFIG_FILES,
  label: 'vitest',
  snapshotGlobs: DEFAULT_VITEST_SNAPSHOT_GLOBS
};

export const RUNNER_DEFAULTS: Record<RunnerName, RunnerDefaults> = {
  playwright: PLAYWRIGHT_DEFAULTS,
  vitest: VITEST_DEFAULTS
};
