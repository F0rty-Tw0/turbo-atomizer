import { posix } from 'node:path';

import {
  ATOMIZER_BLOB_FLAG,
  ATOMIZER_RUNNER_FLAG_PREFIX,
  PLAYWRIGHT_CONFIG_FILES
} from '../../shared/atomizer/common/atomizer.const.ts';
import { runnerNameSchema } from '../../shared/runner/common/runner-name.schema.ts';
import type { RunnerName } from '../../shared/runner/common/runner.type.ts';

const CONFIG_PREFIX = '--config=';

const isPlaywrightArg = (arg: string): boolean => {
  const isConfig = arg.startsWith(CONFIG_PREFIX);

  if (!isConfig) return arg === ATOMIZER_BLOB_FLAG;

  const fileName = posix.basename(arg.slice(CONFIG_PREFIX.length));

  return PLAYWRIGHT_CONFIG_FILES.includes(fileName);
};

/**
 * The first runner flag wins, because sync's flag comes before the args turbo forwards. Throws on an unknown name.
 * For Playwright sync writes no flag, so a flag after Playwright's own args was forwarded; it throws too, or exec would start
 * the other runner with the Playwright config. A custom config name without the blob flag cannot be told apart here.
 */
export const runnerNameOf = (argv: string[]): RunnerName => {
  const flagIndex = argv.findIndex((arg) => arg.startsWith(ATOMIZER_RUNNER_FLAG_PREFIX));
  const flag = argv[flagIndex];

  if (flag === undefined) return runnerNameSchema.parse(undefined);

  const isForwarded = argv.slice(0, flagIndex).some(isPlaywrightArg);

  if (isForwarded) throw new Error(`${flag} cannot be forwarded; turbo-atomizer sync writes it for the packages that need it`);

  const name = flag.slice(ATOMIZER_RUNNER_FLAG_PREFIX.length);

  return runnerNameSchema.parse(name);
};
