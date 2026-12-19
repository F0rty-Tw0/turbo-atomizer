import { runnerNameSchema } from '../../shared/runner/common/runner-name.schema.ts';
import type { RunnerName } from '../../shared/runner/common/runner.type.ts';

const RUNNER_FLAG_PREFIX = '--atomizer-runner=';

/** The first runner flag wins, because sync's flag comes before the args turbo forwards. Throws on an unknown name. */
export const runnerNameOf = (argv: string[]): RunnerName => {
  const flag = argv.find((arg) => arg.startsWith(RUNNER_FLAG_PREFIX));
  const name = flag?.slice(RUNNER_FLAG_PREFIX.length);

  return runnerNameSchema.parse(name);
};
