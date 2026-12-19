import { failExec } from './exec-failure.ts';
import { runPlaywrightFile } from './playwright-file-run.ts';
import { ATOMIZER_DEFINITIONS_TAG, TURBO_ATOMIZER_ARGS_ENV } from '../../shared/atomizer/common/atomizer.const.ts';
import { findPlaywrightConfig } from '../../shared/config/data-access/atomizer-config.store.ts';
import type { FileRun } from '../../shared/runner/common/runner.type.ts';
import { readTurboJson } from '../../shared/turbo/data-access/turbo-json.store.ts';
import { toAtomSlug } from '../../sync/utils/atom-slug.util.ts';
import type { ExecArgs, ExecDeps } from '../common/exec.type.ts';
import { packageFileExists } from '../data-access/package-file.store.ts';
import { resetSlugDir } from '../data-access/slug-dir.store.ts';
import { parseAtomizerArgs } from '../utils/atomizer-args.util.ts';
import { parseExecArgv } from '../utils/exec-argv.util.ts';
import { commaReporterPathMessage, toRunnerExecArgs } from '../utils/playwright-exec-args.util.ts';

const failInvalidAtomizerArgs = (value: string | undefined): number => {
  return failExec(`${TURBO_ATOMIZER_ARGS_ENV} is not a JSON array of strings: ${String(value)}`);
};

const findConfigFile = (cwd: string, execArgs: ExecArgs): string | undefined => {
  const configFile = execArgs.configFile;

  if (configFile === undefined) return findPlaywrightConfig(cwd);

  const exists = packageFileExists(cwd, configFile);

  return exists ? configFile : undefined;
};

/** Spec §6.3 step 1: turbo also schedules the generated package's copy of a file task; that copy exits 0 without running. */
const skipGeneratedCopy = async (cwd: string, taskPath: string): Promise<number> => {
  const turboJson = await readTurboJson(cwd);
  const tags = turboJson?.content.tags ?? [];
  const isGeneratedPackage = tags.includes(ATOMIZER_DEFINITIONS_TAG);

  if (!isGeneratedPackage) return failExec(`no Playwright config in ${cwd}; run from the test package`);

  process.stdout.write(
    `turbo-atomizer: skipped ${taskPath} in the generated package; add --filter=<test package> to avoid scheduling it\n`
  );

  return 0;
};

/** Spec §6.3: runs one spec file's Playwright run in the test package `cwd` and returns the exit code. */
export const runExec = async (argv: string[], cwd: string, deps: ExecDeps): Promise<number> => {
  const envArgs = parseAtomizerArgs(deps.atomizerArgs);
  const execArgs = parseExecArgv(argv, envArgs ?? []);
  const configFile = findConfigFile(cwd, execArgs);

  if (configFile === undefined) return skipGeneratedCopy(cwd, execArgs.taskPath);

  if (envArgs === undefined) return failInvalidAtomizerArgs(deps.atomizerArgs);

  const hasCommaReporterPath = deps.countReporterPath.includes(',');

  if (hasCommaReporterPath) return failExec(commaReporterPathMessage(deps.countReporterPath));

  const hasTaskFile = packageFileExists(cwd, execArgs.taskPath);

  if (!hasTaskFile) return failExec(`${execArgs.taskPath} does not exist; run turbo-atomizer sync`);

  const slug = toAtomSlug(execArgs.taskPath);
  const paths = await resetSlugDir(cwd, slug);
  const args = toRunnerExecArgs(execArgs);
  const lease = await deps.ensureServer(cwd, configFile);

  try {
    const run: FileRun = { args, configFile, leaseEnv: lease.env, packageDir: cwd, paths };

    return await runPlaywrightFile(deps.countReporterPath, run);
  } finally {
    lease.release();
  }
};
