import { ATOMIZER_DEFINITIONS_TAG, TURBO_ATOMIZER_ARGS_ENV } from '../../shared/atomizer/common/atomizer.const.ts';
import { errorMessageOf } from '../../shared/atomizer/utils/error-message.util.ts';
import { findRunnerConfig } from '../../shared/config/data-access/atomizer-config.store.ts';
import { RUNNER_DEFAULTS } from '../../shared/runner/common/runner-defaults.const.ts';
import type { FileRun, Runner, RunnerExecArgs } from '../../shared/runner/common/runner.type.ts';
import { readTurboJson } from '../../shared/turbo/data-access/turbo-json.store.ts';
import { toAtomSlug } from '../../sync/utils/atom-slug.util.ts';
import type { ExecDeps } from '../common/exec-deps.type.ts';
import { packageFileExists } from '../data-access/package-file.store.ts';
import { resetSlugDir } from '../data-access/slug-dir.store.ts';
import { parseAtomizerArgs } from '../utils/atomizer-args.util.ts';
import { failExec } from './exec-failure.ts';

const failInvalidAtomizerArgs = (value: string | undefined): number => {
  return failExec(`${TURBO_ATOMIZER_ARGS_ENV} is not a JSON array of strings: ${String(value)}`);
};

const findConfigFile = (cwd: string, configFile: string | undefined, runner: Runner): string | undefined => {
  if (configFile === undefined) return findRunnerConfig(cwd, runner);

  const exists = packageFileExists(cwd, configFile);

  return exists ? configFile : undefined;
};

/**
 * Spec §6.3 step 1: turbo also schedules the generated package's copy of a file task; that copy exits 0 without running.
 * Anywhere else it fails with `failure`.
 */
const skipGeneratedCopy = async (cwd: string, taskPath: string, failure: string): Promise<number> => {
  const turboJson = await readTurboJson(cwd);
  const tags = turboJson?.content.tags ?? [];
  const isGeneratedPackage = tags.includes(ATOMIZER_DEFINITIONS_TAG);

  if (!isGeneratedPackage) return failExec(failure);

  process.stdout.write(
    `turbo-atomizer: skipped ${taskPath} in the generated package; add --filter=<test package> to avoid scheduling it\n`
  );

  return 0;
};

const rejectExecArgs = async (cwd: string, taskPath: string | undefined, error: unknown): Promise<number> => {
  const failure = errorMessageOf(error);

  if (taskPath === undefined) return failExec(failure);

  return skipGeneratedCopy(cwd, taskPath, failure);
};

/** Spec §6.3: runs one spec file with the runner in the test package `cwd` and returns the exit code. */
export const runExec = async (argv: string[], cwd: string, deps: ExecDeps): Promise<number> => {
  const { runner } = deps;
  const envArgs = parseAtomizerArgs(deps.atomizerArgs);
  let args: RunnerExecArgs;

  try {
    args = runner.parseExecArgs(argv, envArgs ?? []);
  } catch (error) {
    return rejectExecArgs(cwd, argv[0], error);
  }

  const configFile = findConfigFile(cwd, args.configFile, runner);

  if (configFile === undefined) {
    const { label } = RUNNER_DEFAULTS[runner.name];

    return skipGeneratedCopy(cwd, args.taskPath, `no ${label} config in ${cwd}; run from the test package`);
  }

  if (envArgs === undefined) return failInvalidAtomizerArgs(deps.atomizerArgs);

  const hasTaskFile = packageFileExists(cwd, args.taskPath);

  if (!hasTaskFile) return failExec(`${args.taskPath} does not exist; run turbo-atomizer sync`);

  const slug = toAtomSlug(args.taskPath);
  const paths = await resetSlugDir(cwd, slug, runner.blobFile);
  const lease = await deps.ensureServer(cwd, configFile);

  try {
    const run: FileRun = { args, configFile, leaseEnv: lease.env, packageDir: cwd, paths };

    return await runner.runFile(run);
  } finally {
    lease.release();
  }
};
