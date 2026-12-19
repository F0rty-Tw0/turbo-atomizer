import { relative } from 'node:path';

import { planInit } from './init-preflight.ts';
import { MERGE_CONFIG_FILE } from '../../reports/common/reports.const.ts';
import { ATOMIZER_CONFIG_FILE, ATOMIZER_OUTPUT_DIR } from '../../shared/atomizer/common/atomizer.const.ts';
import { writeAtomizerConfigFile } from '../../shared/config/data-access/atomizer-config.store.ts';
import { METADATA_ONLY } from '../../shared/runner/common/runner.const.ts';
import type { Runner, RunnerEntries } from '../../shared/runner/common/runner.type.ts';
import { runnerConfigFields } from '../../shared/runner/utils/runner-config-fields.util.ts';
import type { JsonEdit } from '../../shared/turbo/common/turbo-json.type.ts';
import { editTurboJson } from '../../shared/turbo/data-access/turbo-json.store.ts';
import { getTurboVersion } from '../../shared/turbo/data-access/turbo-version.path.ts';
import { NPM_LOCKFILE, PNPM_LOCKFILE } from '../../shared/workspace/common/workspace.const.ts';
import { ensureGitignoreLines } from '../../shared/workspace/data-access/gitignore.store.ts';
import { runInstall } from '../../shared/workspace/data-access/install.process.ts';
import { ensureRootDevDependency } from '../../shared/workspace/data-access/root-package-json.store.ts';
import { ensureWorkspaceGlob } from '../../shared/workspace/data-access/workspace-globs.store.ts';
import { syncPackage } from '../../sync/domain-logic/sync.ts';
import { InitConflictException } from '../common/init-conflict.exception.ts';
import type { InitDeps, InitOptions, InitPlan, InitReport, PeerVersions, TurboJsonPlan } from '../common/init.type.ts';
import { writeGeneratedPackage } from '../data-access/generated-package.store.ts';

type InitChange = {
  readonly changed: boolean;
  readonly label: string;
};

const CLI_PACKAGE = 'turbo-atomizer';

/** turbo writes the log of each task there. A log that git does not ignore is an input of every file task, so none is ever cached. */
const TURBO_LOG_DIR = '.turbo/';

const GITIGNORE_LINES = [`${ATOMIZER_OUTPUT_DIR}/`, MERGE_CONFIG_FILE, TURBO_LOG_DIR];

const experimentalTaskCommand: JsonEdit = { path: ['futureFlags', 'experimentalTaskCommand'], value: true };
const affectedUsingTaskInputs: JsonEdit = { path: ['futureFlags', 'affectedUsingTaskInputs'], value: true };
const FUTURE_FLAG_EDITS = [experimentalTaskCommand, affectedUsingTaskInputs];

const testTurboJsonEdits = (plan: TurboJsonPlan): JsonEdit[] => {
  switch (plan.kind) {
    case 'create': {
      const create: JsonEdit = { path: [], value: plan.content };

      return [create];
    }

    case 'edit':
      return plan.edits;

    case 'unchanged':
    case 'conflict':
      return [];
  }
};

const isChanged = (change: InitChange): boolean => change.changed;

/** Steps 3, 5–9 in spec order; each checks before it writes and reports whether it changed a file. */
const writeInitFiles = async (plan: InitPlan): Promise<string[]> => {
  const { generated, packageDir, pm, root } = plan;
  const packagePath = relative(root, packageDir).replaceAll('\\', '/');
  const generatedPath = `${root}/${generated.dir}`;
  const globsFile = pm === 'pnpm' ? 'pnpm-workspace.yaml' : 'package.json workspaces';
  const runnerFields = runnerConfigFields(plan.runner.name);
  const configWritten = await writeAtomizerConfigFile(packageDir, { ...runnerFields, generatedPackage: generated.dir });
  const packageWritten = await writeGeneratedPackage(generatedPath, generated.name, plan.config.task);
  const globAdded = await ensureWorkspaceGlob(root, pm, generated.dir);
  const flagsSet = await editTurboJson(root, FUTURE_FLAG_EDITS);
  const testTurboJsonWritten = await editTurboJson(packageDir, testTurboJsonEdits(plan.turboJsonPlan));
  const devDependencyAdded = await ensureRootDevDependency(root, CLI_PACKAGE, `^${plan.cliVersion}`);
  const gitignoreEdited = await ensureGitignoreLines(root, GITIGNORE_LINES);
  const changes: InitChange[] = [
    { changed: configWritten, label: `${packagePath}/${ATOMIZER_CONFIG_FILE}` },
    { changed: packageWritten, label: `${generated.dir}/ (generated package ${generated.name})` },
    { changed: globAdded, label: globsFile },
    { changed: flagsSet, label: 'root turbo.json futureFlags' },
    { changed: testTurboJsonWritten, label: `${packagePath}/turbo.json` },
    { changed: devDependencyAdded, label: `package.json devDependencies ${CLI_PACKAGE}` },
    { changed: gitignoreEdited, label: '.gitignore' }
  ];

  return changes.filter(isChanged).map((change): string => change.label);
};

/** Step 11: sync only when the runner's config already carries the helper metadata; init never edits that config. */
const syncOrNextSteps = async (plan: InitPlan, base: InitReport, entries: RunnerEntries): Promise<InitReport> => {
  const { config, packageDir, runner } = plan;
  const listing = await runner.describe(packageDir, config.configFile, METADATA_ONLY);

  if (listing.metadata === undefined) {
    const nextSteps = runner.nextSteps(config.configFile, plan.packageName);
    const skipped: InitReport = { ...base, nextSteps };

    return skipped;
  }

  const sync = await syncPackage(packageDir, { check: false, entries });
  const synced: InitReport = { ...base, sync };

  return synced;
};

/** Sets up one test package (spec §6.1); a re-run changes nothing and installs nothing. */
export const initPackage = async (options: InitOptions, deps: InitDeps): Promise<InitReport> => {
  const plan = await planInit(options, deps.versions);
  const changes = await writeInitFiles(plan);

  if (changes.length > 0) await deps.install(plan.root, plan.pm);

  const lockfile = plan.pm === 'pnpm' ? PNPM_LOCKFILE : NPM_LOCKFILE;
  const base: InitReport = {
    changes,
    lockfile,
    nextSteps: [],
    packageDir: plan.packageDir,
    sync: undefined,
    warnings: plan.warnings
  };

  return syncOrNextSteps(plan, base, options.entries);
};

const readTurboVersion = async (root: string): Promise<string> => {
  try {
    return await getTurboVersion(root);
  } catch {
    throw new InitConflictException(
      root,
      'cannot read turbo/package.json from the workspace root; install turbo there, then re-run init.'
    );
  }
};

const readPeerVersions = async (root: string, packageDir: string, runner: Pick<Runner, 'version'>): Promise<PeerVersions> => {
  const turbo = await readTurboVersion(root);
  const runnerVersion = runner.version(packageDir);
  const versions: PeerVersions = { runner: runnerVersion, turbo };

  return versions;
};

const INIT_DEPS: InitDeps = { install: runInstall, versions: readPeerVersions };

/** `initPackage` with the real install and the versions resolved from the workspace root and the test package. */
export const runInit = async (options: InitOptions): Promise<InitReport> => initPackage(options, INIT_DEPS);
