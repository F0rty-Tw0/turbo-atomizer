import { constants } from 'node:os';
import { join } from 'node:path';

import { loadAtomizerConfig } from '../../shared/config/domain-logic/atomizer-config.ts';
import { currentGitBranch, hasGitRef } from '../../shared/git/data-access/git-branch.process.ts';
import { turboQueryAffectedTasks } from '../../shared/turbo/data-access/turbo-query.process.ts';
import { runTurbo } from '../../shared/turbo/data-access/turbo-run.process.ts';
import { findWorkspaceRoot } from '../../shared/turbo/data-access/workspace-root.store.ts';
import { readPackageName } from '../../shared/workspace/data-access/package-name.store.ts';
import { FIRST_DEFAULT_BASE } from '../common/affected.const.ts';
import type { AffectedDeps } from '../common/affected.type.ts';
import { selectPackageTasks, toTurboRunArgs } from '../utils/affected-tasks.util.ts';
import { defaultBranchWarning } from '../utils/default-branch-warning.util.ts';
import { toTurboExitCode } from '../utils/turbo-exit.util.ts';

const runTurboTasks = async (root: string, args: string[]): Promise<number> => {
  const exit = await runTurbo(root, args);

  return toTurboExitCode(exit, constants.signals);
};

export const TURBO_AFFECTED_DEPS: AffectedDeps = {
  currentBranch: currentGitBranch,
  hasGitRef,
  queryAffectedTasks: turboQueryAffectedTasks,
  runTurbo: runTurboTasks
};

const failAffected = (message: string): number => {
  process.stderr.write(`turbo-atomizer affected: ${message}\n`);

  return 1;
};

const reportNothingAffected = async (root: string, packageName: string, deps: AffectedDeps): Promise<number> => {
  const branch = await deps.currentBranch(root);
  const hasMain = await deps.hasGitRef(root, FIRST_DEFAULT_BASE);
  const warning = defaultBranchWarning(branch, hasMain, process.env);

  process.stdout.write(`no affected file tasks in ${packageName}\n`);

  if (warning !== undefined) process.stderr.write(`turbo-atomizer affected: warning: ${warning}\n`);

  return 0;
};

/** Spec §6.6: runs the affected file tasks of one test package through `turbo run` and returns turbo's exit code. */
export const affectedPackage = async (packageDir: string, forwarded: string[], deps: AffectedDeps): Promise<number> => {
  const loaded = await loadAtomizerConfig(packageDir);
  const packageName = await readPackageName(packageDir);

  if (packageName === undefined) return failAffected(`${join(packageDir, 'package.json')} has no name`);

  const root = await findWorkspaceRoot(packageDir);
  const fullNames = await deps.queryAffectedTasks(root, loaded.config.task);
  const taskNames = selectPackageTasks(fullNames, packageName);

  if (taskNames.length === 0) return reportNothingAffected(root, packageName, deps);

  const args = toTurboRunArgs(taskNames, packageName, forwarded);

  return deps.runTurbo(root, args);
};
