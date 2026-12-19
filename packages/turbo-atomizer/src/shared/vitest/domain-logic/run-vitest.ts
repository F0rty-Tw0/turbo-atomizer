import { resolve } from 'node:path';

import type { TestRunResult, TestSpecification, Vitest } from 'vitest/node';

import type { VitestReporterPluginOptions, VitestRunInput } from '../common/vitest-run.type.ts';
import { loadVitest } from '../data-access/vitest-module.path.ts';
import { vitestReporterPlugin } from '../utils/vitest-reporter-plugin.util.ts';
import { isNodeSpecification } from '../utils/vitest-spec-files.util.ts';

const RELATIVE_PATH = /^\.\.?\//;

/** vitest resolves a relative reporter path only when it comes from its own command line. */
const toReporterPath = (reporter: string, packageDir: string): string => {
  const isRelative = RELATIVE_PATH.test(reporter);

  if (!isRelative) return reporter;

  return resolve(packageDir, reporter);
};

const openVitest = async (packageDir: string, input: VitestRunInput, withProject: boolean): Promise<Vitest> => {
  const { config, node } = await loadVitest(packageDir);
  const { options } = node.parseCLI(['vitest', 'run', ...input.runnerArgs]);
  const pluginOptions: VitestReporterPluginOptions = {
    addReporters: input.addReporters.map((reporter): string => toReporterPath(reporter, packageDir)),
    defaultReporters: config.configDefaults.reporters,
    mode: 'file',
    paths: input.paths
  };
  const plugins = [vitestReporterPlugin(pluginOptions)];

  if (!withProject) delete options.project;

  return node.createVitest(
    {
      ...options,
      // The cache is one `results.json` per package, and the file tasks that run at the same time would all write it.
      cache: false,
      config: resolve(packageDir, input.configFile),
      passWithNoTests: false,
      run: true,
      watch: false
    },
    { plugins }
  );
};

const findSpecifications = async (vitest: Vitest, packageDir: string, taskPath: string): Promise<TestSpecification[]> => {
  const moduleId = resolve(packageDir, taskPath).replaceAll('\\', '/');
  const specifications = await vitest.globTestSpecifications();
  const nodeSpecifications = specifications.filter(isNodeSpecification);

  return nodeSpecifications.filter((specification): boolean => specification.moduleId === moduleId);
};

/** True when a project has the file and only the user's `--project` leaves it out. */
const isLeftOutByProject = async (filtered: Vitest, packageDir: string, input: VitestRunInput): Promise<boolean> => {
  if (filtered.config.project.length === 0) return false;

  const vitest = await openVitest(packageDir, input, false);
  const specifications = await findSpecifications(vitest, packageDir, input.taskPath);

  await vitest.close();

  return specifications.length > 0;
};

/** The run without a test: writes an empty blob for the merge when the file is left out on purpose, else fails. */
const runNothing = async (vitest: Vitest, packageDir: string, input: VitestRunInput): Promise<void> => {
  const isLeftOut = await isLeftOutByProject(vitest, packageDir, input);

  if (!isLeftOut) {
    process.stderr.write(`turbo-atomizer: ${input.taskPath} is in no vitest project; run turbo-atomizer sync\n`);
    process.exitCode = 1;

    return;
  }

  // Otherwise vitest fails a run without files, in its output and reports too.
  vitest.config.passWithNoTests = true;
  await vitest.runTestSpecifications([]);
};

const failOnFlakyTests = (result: TestRunResult): void => {
  for (const testModule of result.testModules) {
    for (const test of testModule.children.allTests()) {
      const isFlaky = test.diagnostic()?.flaky ?? false;

      if (!isFlaky) continue;

      process.stderr.write(`flaky test: ${test.fullName}\n`);
      process.exitCode = 1;
    }
  }
};

const runSpecFile = async (vitest: Vitest, packageDir: string, input: VitestRunInput): Promise<void> => {
  await vitest.standalone();

  const specifications = await findSpecifications(vitest, packageDir, input.taskPath);

  if (specifications.length === 0) return runNothing(vitest, packageDir, input);

  const result = await vitest.runTestSpecifications(specifications);

  if (input.failOnFlaky) failOnFlakyTests(result);
};

/**
 * Runs one spec file in this process and leaves the result in `process.exitCode`. It ends with `exit()` and not
 * `close()`, because `exit()` also stops a process that a forgotten handle keeps alive. An error during the run, such as
 * one from a reporter, is printed here, so that `exit()` still runs the teardown of the user's `globalSetup`.
 */
export const runVitest = async (packageDir: string, input: VitestRunInput): Promise<void> => {
  const vitest = await openVitest(packageDir, input, true);

  try {
    await runSpecFile(vitest, packageDir, input);
  } catch (error) {
    vitest.logger.printError(error, { fullStack: true, type: 'Unhandled Error' });
    process.exitCode = 1;
  }

  await vitest.exit();
};
