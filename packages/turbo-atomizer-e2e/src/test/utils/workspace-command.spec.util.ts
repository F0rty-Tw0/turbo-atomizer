import { spawn } from 'node:child_process';
import type { ChildProcessByStdio } from 'node:child_process';
import { delimiter, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import type { Readable } from 'node:stream';

import { GIT_ENV, QUIET_ENV } from '../common/fixture-workspace.const.ts';
import type { CommandEnv, RunResult, RunningCommand } from '../common/fixture-workspace.type.ts';
import { killQuietly, killWorkspaceProcesses } from './workspace-processes.spec.util.ts';

/** Below the 300 s of a test, so a command that hangs fails its test with what it printed, and not with a bare timeout. */
const COMMAND_TIMEOUT_MS = 150_000;

/** Of a command that was killed at its limit; no command of a fixture exits with it. */
export const TIMEOUT_EXIT_CODE = 124;

const DROPPED_KEYS = new Set(['FORCE_COLOR', 'NODE_ENV', 'TEST']);

const DROPPED_PREFIXES = ['GITHUB_', 'TURBO_', 'VITEST'];

/**
 * Outer `TURBO_*` settings (remote cache, SCM base), `FORCE_COLOR`, which would colour the output the specs read, and the
 * runner's `GITHUB_*`: with `GITHUB_ACTIONS` and `GITHUB_BASE_REF` set, a turbo run without a base takes it from the PR, fails to
 * find that ref in the fixture repo and treats every file as changed. `VITEST*`, `TEST` and `NODE_ENV` come from the vitest that
 * runs the specs; with them the vitest of a fixture would think it runs inside another one.
 */
const isDroppedKey = (key: string): boolean => {
  const hasDroppedPrefix = DROPPED_PREFIXES.some((prefix): boolean => key.startsWith(prefix));

  return hasDroppedPrefix || DROPPED_KEYS.has(key);
};

const definedEntries = (env: NodeJS.ProcessEnv): [string, string][] => {
  const entries: [string, string][] = [];

  for (const [key, value] of Object.entries(env)) {
    const isDropped = isDroppedKey(key);
    const isKept = value !== undefined && !isDropped;

    if (isKept) entries.push([key, value]);
  }

  return entries;
};

const isPathKey = (key: string): boolean => key.toUpperCase() === 'PATH';

/** The vitest env minus the dropped keys, plus the workspace bins first on PATH. */
export const commandEnv = (root: string, overrides: CommandEnv): CommandEnv => {
  const inherited = Object.fromEntries(definedEntries(process.env));
  // Windows spells it `Path`; a second `PATH` key would leave the child with either one
  const pathKey = Object.keys(inherited).find(isPathKey) ?? 'PATH';
  const outerPath = inherited[pathKey] ?? '';
  const binDir = join(root, 'node_modules', '.bin');
  const path = `${binDir}${delimiter}${outerPath}`;
  const env: CommandEnv = { ...inherited, ...QUIET_ENV, ...GIT_ENV, [pathKey]: path, ...overrides };

  return env;
};

/**
 * Collects the output of `child`, which was just spawned in the workspace `root`; `result` never rejects on a non-zero exit.
 * After `timeoutMs` every process of the workspace is killed, and `result` has exit code 124 and the output so far.
 */
export const runningCommandOf = (
  child: ChildProcessByStdio<null, Readable, Readable>,
  root: string,
  timeoutMs = COMMAND_TIMEOUT_MS
): RunningCommand => {
  const startedAt = performance.now();
  const stdoutChunks: Buffer[] = [];
  const stderrChunks: Buffer[] = [];

  child.stdout.on('data', (chunk: Buffer): number => stdoutChunks.push(chunk));
  child.stderr.on('data', (chunk: Buffer): number => stderrChunks.push(chunk));

  const result = new Promise<RunResult>((resolve, reject): void => {
    const settle = (code: number | null): void => {
      const stdout = Buffer.concat(stdoutChunks).toString('utf8');
      const stderr = Buffer.concat(stderrChunks).toString('utf8');
      const durationMs = Math.round(performance.now() - startedAt);
      const finished: RunResult = { exitCode: code ?? 1, stdout, stderr, durationMs };

      resolve(finished);
    };

    const stopHanging = async (): Promise<void> => {
      stderrChunks.push(Buffer.from(`\n[e2e] killed after ${String(timeoutMs)} ms\n`));
      child.off('close', settle);
      killQuietly(child.pid ?? 0);
      await killWorkspaceProcesses(root);
      settle(TIMEOUT_EXIT_CODE);
    };

    const limit = setTimeout((): void => void stopHanging().catch(reject), timeoutMs);

    child.on('error', reject);
    child.on('close', settle);
    child.on('close', (): void => clearTimeout(limit));
  });
  const running: RunningCommand = { pid: child.pid ?? 0, result };

  return running;
};

/** Starts `command` through a shell in `root`; `result` collects its output and never rejects on a non-zero exit. */
export const startCommand = (root: string, command: string, overrides: CommandEnv = {}): RunningCommand => {
  const env = commandEnv(root, overrides);
  const child = spawn(command, { cwd: root, env, shell: true, stdio: ['ignore', 'pipe', 'pipe'] });

  return runningCommandOf(child, root);
};

/** Runs `command` through a shell in `root` and collects its output; never rejects on a non-zero exit. */
export const runCommand = async (root: string, command: string, overrides: CommandEnv = {}): Promise<RunResult> => {
  const running = startCommand(root, command, overrides);

  return running.result;
};

/** `path` in double quotes for the shell; backslashes stay as they are, which Windows paths need. */
export const quotedPath = (path: string): string => `"${path}"`;

/** Everything a command printed, for assertion messages that explain a failed run. */
export const outputOf = (result: RunResult): string => `${result.stdout}${result.stderr}`;

/** Runs `command` like `runCommand` and throws with its output when it exits non-zero. */
export const runChecked = async (root: string, command: string): Promise<RunResult> => {
  const result = await runCommand(root, command);

  if (result.exitCode === 0) return result;

  throw new Error(`\`${command}\` exited ${String(result.exitCode)} in ${root}\n${result.stdout}\n${result.stderr}`);
};
