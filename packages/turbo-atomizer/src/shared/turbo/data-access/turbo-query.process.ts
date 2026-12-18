import { spawn } from 'node:child_process';
import { sep } from 'node:path';

import { resolveTurboBin } from './turbo-bin.path.ts';
import { ATOMIZER_TASK_TAG_PREFIX } from '../../atomizer/common/atomizer.const.ts';
import { toStderrTail } from '../../playwright/utils/playwright-list-mapper.util.ts';
import { TurboQueryException } from '../common/turbo-query.exception.ts';
import { affectedTasksResultSchema, fileDepsResultSchema, packageTasksResultSchema } from '../common/turbo-query.schema.ts';
import type { PackageTasks } from '../common/turbo-query.type.ts';
import { SCM_BASE_ENV, SCM_HEAD_ENV } from '../common/turbo.const.ts';
import { toPosixPath, toWorkspaceFiles } from '../utils/turbo-query-path.util.ts';

type TurboQueryRun = {
  readonly bin: string;
  readonly query: string;
  readonly root: string;
};

type DependencyPackage = {
  readonly name: string;
  readonly path: string;
  readonly tasks: TaskItems;
};

type TaskItems = {
  readonly items: TaskItem[];
};

type TaskItem = {
  readonly name: string;
};

const ROOT_PACKAGE_NAME = '//';

const runQuery = async (run: TurboQueryRun): Promise<string> => {
  return new Promise((resolve, reject): void => {
    const child = spawn(process.execPath, [run.bin, 'query', run.query], { cwd: run.root, stdio: ['ignore', 'pipe', 'pipe'] });
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];

    const settle = (code: number | null): void => {
      const stdout = Buffer.concat(stdoutChunks).toString('utf8');
      const stderr = Buffer.concat(stderrChunks).toString('utf8');

      if (code === 0) return void resolve(stdout);

      reject(new TurboQueryException(`exit code ${String(code)} in ${run.root}`, toStderrTail(stderr)));
    };

    child.stdout.on('data', (chunk: Buffer): number => stdoutChunks.push(chunk));
    child.stderr.on('data', (chunk: Buffer): number => stderrChunks.push(chunk));
    child.on('error', reject);
    child.on('close', settle);
  });
};

const queryTurbo = async (root: string, query: string): Promise<unknown> => {
  const bin = resolveTurboBin(root);
  const run: TurboQueryRun = { bin, query, root };
  const stdout = await runQuery(run);
  const result: unknown = JSON.parse(stdout);

  return result;
};

const isWorkspacePackage = (dependency: DependencyPackage): boolean => dependency.name !== ROOT_PACKAGE_NAME;

const taskName = (task: TaskItem): string => task.name;

const toPackageTasks = (dependency: DependencyPackage): PackageTasks => {
  const tasks = dependency.tasks.items.map(taskName);
  const dir = toPosixPath(dependency.path, sep);
  const packageTasks: PackageTasks = { name: dependency.name, dir, tasks };

  return packageTasks;
};

/**
 * Files `file` imports, transitively, as posix paths relative to `root` on every OS; `file` is relative to `root` too.
 * `node_modules` files are dropped. Unresolvable imports are skipped: turbo exits 0 for them.
 */
export const turboQueryFileDeps = async (root: string, file: string): Promise<string[]> => {
  const path = JSON.stringify(file);
  const query = `{ file(path: ${path}) { dependencies(emitErrors: false) { files { items { path } } } } }`;
  const raw = await queryTurbo(root, query);
  const result = fileDepsResultSchema.parse(raw);
  const paths = result.data.file.dependencies.files.items.map((item): string => item.path);

  return toWorkspaceFiles(paths, sep);
};

/** The direct workspace dependencies of `packageName` with their task names; the root package `//` is dropped. */
export const turboQueryPackageTasks = async (root: string, packageName: string): Promise<PackageTasks[]> => {
  const name = JSON.stringify(packageName);
  const query = `{ package(name: ${name}) { directDependencies { items { name path tasks { items { name } } } } } }`;
  const raw = await queryTurbo(root, query);
  const result = packageTasksResultSchema.parse(raw);
  const dependencies = result.data.package.directDependencies.items.filter(isWorkspacePackage);

  return dependencies.map(toPackageTasks);
};

/** A query argument for a git ref from the environment; unset or empty leaves the ref to turbo's default. */
const refArgument = (name: string, envKey: string): string[] => {
  const ref = process.env[envKey];

  if (ref === undefined || ref === '') return [];

  return [`${name}: ${JSON.stringify(ref)}`];
};

/**
 * Full names (`<package>#<task>`) of the affected tasks tagged `atomizer:<task>`, in every package that carries the tag.
 * `TURBO_SCM_BASE` and `TURBO_SCM_HEAD` go in as arguments: a raw `turbo query` (2.11.17) ignores the variables, unlike
 * `turbo run --affected`, and would report nothing on the default branch.
 */
export const turboQueryAffectedTasks = async (root: string, task: string): Promise<string[]> => {
  const tag = JSON.stringify(`${ATOMIZER_TASK_TAG_PREFIX}${task}`);
  const taskFilter = `taskFilter: { has: { field: TAG, value: ${tag} } }`;
  const baseArgument = refArgument('base', SCM_BASE_ENV);
  const headArgument = refArgument('head', SCM_HEAD_ENV);
  const queryArguments = [...baseArgument, ...headArgument, taskFilter];
  const query = `{ affectedTasks(${queryArguments.join(', ')}) { items { fullName } } }`;
  const raw = await queryTurbo(root, query);
  const result = affectedTasksResultSchema.parse(raw);

  return result.data.affectedTasks.items.map((item): string => item.fullName);
};
