import { ATOMIZER_RUNNER_FLAG_PREFIX } from '../../shared/atomizer/common/atomizer.const.ts';
import { runnerNameSchema } from '../../shared/runner/common/runner-name.schema.ts';
import type { RunnerName } from '../../shared/runner/common/runner.type.ts';

/**
 * The first runner flag wins, because sync's flag comes before the args turbo forwards. For Playwright sync writes no flag,
 * so there a forwarded one picks the runner. Throws on an unknown name.
 */
export const runnerNameOf = (argv: string[]): RunnerName => {
  const flag = argv.find((arg) => arg.startsWith(ATOMIZER_RUNNER_FLAG_PREFIX));
  const name = flag?.slice(ATOMIZER_RUNNER_FLAG_PREFIX.length);

  return runnerNameSchema.parse(name);
};
