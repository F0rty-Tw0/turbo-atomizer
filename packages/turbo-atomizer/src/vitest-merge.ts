import { resolve } from 'node:path';

import { errorMessageOf } from './shared/atomizer/utils/error-message.util.ts';
import { vitestMergeInputSchema } from './shared/vitest/common/vitest-merge.schema.ts';
import type { VitestMergeInput, VitestReporterPluginOptions } from './shared/vitest/common/vitest-run.type.ts';
import { loadVitest } from './shared/vitest/data-access/vitest-module.path.ts';
import { vitestReporterPlugin } from './shared/vitest/utils/vitest-reporter-plugin.util.ts';

const mergeBlobs = async (input: VitestMergeInput): Promise<void> => {
  const { config, node } = await loadVitest(input.packageDir);
  const pluginOptions: VitestReporterPluginOptions = { defaultReporters: config.configDefaults.reporters, mode: 'merge' };
  const plugins = [vitestReporterPlugin(pluginOptions)];
  const configFile = resolve(input.packageDir, input.configFile);
  // Without `passWithNoTests` a merge fails when the user's `--project` left out every file that ran.
  const vitest = await node.createVitest({ config: configFile, passWithNoTests: true, watch: false }, { plugins });

  try {
    await vitest.mergeReports(input.blobDir);
  } catch (error) {
    process.stderr.write(`${errorMessageOf(error)}\n`);
    process.exitCode = 1;
  }

  await vitest.exit();
};

/*
 * The child process that merges the vitest blobs of one package. Internal; `mergeVitestReports` spawns it in the test
 * package. vitest sets `process.exitCode` for a failed test in a blob. It ends with `exit()` and not `close()`, because
 * the user's config can leave a timer or a socket open. The outer catch is for a vitest that could not start or stop.
 */
try {
  const rawInput: unknown = JSON.parse(process.argv[2] ?? '');
  const input = vitestMergeInputSchema.parse(rawInput);

  await mergeBlobs(input);
} catch (error) {
  process.stderr.write(`${errorMessageOf(error)}\n`, (): void => process.exit(1));
}
