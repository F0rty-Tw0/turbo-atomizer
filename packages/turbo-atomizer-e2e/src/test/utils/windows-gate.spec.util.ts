import { basename } from 'node:path';

import { TEST_PACKAGE_DIR } from '../common/fixture-workspace.const.ts';
import type { FixtureWorkspace } from '../common/fixture-workspace.type.ts';
import { jsonObjectSchema } from '../common/turbo-summary.schema.ts';
import type { TurboRunSnapshot, WindowsProcess } from '../common/workspace-process.type.ts';
import { descendantPids } from './windows-processes.spec.util.ts';
import { outputOf, runChecked, runCommand } from './workspace-command.spec.util.ts';

const CONFIG_PATH = `${TEST_PACKAGE_DIR}/turbo-atomizer.json`;

const SUPERVISOR_ENTRY = 'supervisor.js';

const TURBO_EXE = 'turbo.exe';

/** Playwright's Chromium is `chrome-headless-shell.exe` (CI installs `--only-shell`) or `headless_shell.exe`. */
const BROWSER_MARK = 'headless';

const ERROR_PREFIX = 'ERROR:';

/** What taskkill says about a process that ended after it was listed and before it was killed; which one depends on how far the exit got. */
const EXITED_REASONS = ['Reason: There is no running instance of the task.', 'Reason: The operation attempted is not supported.'];

/** Whether every error in a failed taskkill's `stderr` is about a process that had already exited. */
export const onlyExitedProcesses = (stderr: string): boolean => {
  const lines = stderr.split('\n').map((line): string => line.trim());
  const errors = lines.filter((line): boolean => line.startsWith(ERROR_PREFIX));
  const exited = lines.filter((line): boolean => EXITED_REASONS.includes(line));

  return errors.length > 0 && errors.length === exited.length;
};

/**
 * `taskkill /F` on `pid`, and on its whole process tree when `tree` is set. Killing a child can end its parent shell before
 * taskkill reaches it; taskkill then exits non-zero although the process is gone, so a tree kill ignores that error.
 */
export const taskkill = async (pid: number, tree: boolean): Promise<void> => {
  const treeFlag = tree ? ' /T' : '';
  const command = `taskkill /PID ${String(pid)} /F${treeFlag}`;
  const result = await runCommand(process.cwd(), command);
  const isOnlyExited = onlyExitedProcesses(result.stderr);
  const isGone = tree && isOnlyExited;

  if (result.exitCode === 0 || isGone) return;

  throw new Error(`\`${command}\` exited ${String(result.exitCode)}\n${outputOf(result)}`);
};

/** Sets `server.idleMs` in the test package's config, syncs and commits, so the supervisor outlives the gaps between runs. */
export const setServerIdleMs = async (workspace: FixtureWorkspace, idleMs: number): Promise<void> => {
  const text = await workspace.read(CONFIG_PATH);
  const raw: unknown = JSON.parse(text);
  const config = jsonObjectSchema.parse(raw);
  const server = { idleMs };
  const updated = { ...config, server };

  await workspace.edit(CONFIG_PATH, `${JSON.stringify(updated, null, 2)}\n`);
  await runChecked(workspace.root, 'turbo-atomizer sync');
  await workspace.commit('server idle');
};

/** The supervisors of `root`: `node <package>/supervisor.js <package dir> <config file>`, both paths inside `root`. */
export const supervisorsOf = (processes: WindowsProcess[], root: string): WindowsProcess[] => {
  const name = basename(root);

  return processes.filter((entry): boolean => entry.commandLine.includes(SUPERVISOR_ENTRY) && entry.commandLine.includes(name));
};

/** `pid`'s descendants minus every supervisor among them and the supervisor's own tree, which outlives turbo by design. */
export const runDescendants = (processes: WindowsProcess[], pid: number, root: string): WindowsProcess[] => {
  const supervisorPids = supervisorsOf(processes, root).map((entry): number => entry.pid);
  const supervisorTrees = supervisorPids.flatMap((supervisorPid): number[] => descendantPids(processes, supervisorPid));
  const excluded = new Set([...supervisorPids, ...supervisorTrees]);
  const descendants = new Set(descendantPids(processes, pid));

  return processes.filter((entry): boolean => descendants.has(entry.pid) && !excluded.has(entry.pid));
};

/** Entries of `snapshot` still running in `processes`: same pid and command line, so a reused pid does not count. */
export const survivorsOf = (snapshot: WindowsProcess[], processes: WindowsProcess[]): WindowsProcess[] => {
  const running = new Set(processes.map((entry): string => `${String(entry.pid)} ${entry.commandLine}`));

  return snapshot.filter((entry): boolean => running.has(`${String(entry.pid)} ${entry.commandLine}`));
};

/** turbo.exe under `shellPid` and its run's processes, once a headless browser runs among them; undefined until then. */
export const browserRunSnapshot = (processes: WindowsProcess[], shellPid: number, root: string): TurboRunSnapshot | undefined => {
  const shellTree = new Set(descendantPids(processes, shellPid));
  const turbo = processes.find((entry): boolean => shellTree.has(entry.pid) && entry.name.toLowerCase() === TURBO_EXE);

  if (turbo === undefined) return undefined;

  const descendants = runDescendants(processes, turbo.pid, root);
  const hasBrowser = descendants.some((entry): boolean => entry.name.includes(BROWSER_MARK));

  if (!hasBrowser) return undefined;

  const snapshot: TurboRunSnapshot = { turboPid: turbo.pid, processes: descendants };

  return snapshot;
};

/** Length of the longest command line containing `needle` under `shellPid`, so a spec file running in parallel does not count; undefined when none runs. */
export const longestCommandLine = (processes: WindowsProcess[], shellPid: number, needle: string): number | undefined => {
  const shellTree = new Set(descendantPids(processes, shellPid));
  const matching = processes.filter((entry): boolean => shellTree.has(entry.pid) && entry.commandLine.includes(needle));
  const lengths = matching.map((entry): number => entry.commandLine.length);

  if (lengths.length === 0) return undefined;

  return Math.max(...lengths);
};
