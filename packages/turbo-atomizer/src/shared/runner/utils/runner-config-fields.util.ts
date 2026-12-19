import type { ParsedAtomizerConfig } from '../../config/common/atomizer-config.type.ts';
import type { RunnerName } from '../common/runner.type.ts';

type RunnerConfigFields = Partial<Pick<ParsedAtomizerConfig, 'runner'>>;

const VITEST_FIELDS: RunnerConfigFields = { runner: 'vitest' };

const CONFIG_FIELDS: Record<RunnerName, RunnerConfigFields> = {
  playwright: {},
  vitest: VITEST_FIELDS
};

/** The atomizer config fields that pick the runner. Playwright needs none, because it is the default. */
export const runnerConfigFields = (name: RunnerName): RunnerConfigFields => CONFIG_FIELDS[name];
