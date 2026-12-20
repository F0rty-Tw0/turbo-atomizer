import { execFile } from 'node:child_process';
import { readFile, readdir, readlink } from 'node:fs/promises';
import { basename, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';

import type { PortRange } from '../common/port-range.type.ts';
import type { ProcessEntry, WindowsProcess } from '../common/workspace-process.type.ts';
import { currentPortRange } from './free-port.spec.util.ts';
import { loggedServerPids } from './server-starts.spec.util.ts';
import { windowsProcesses } from './windows-processes.spec.util.ts';

const execFileAsync = promisify(execFile);

const POLL_MS = 50;

/** How long a killed process may take to leave the process list. */
const EXIT_TIMEOUT_MS = 10_000;

const PS_LINE = /^\s*(\d+)\s+(.*)$/;

/** The fixtures' webServer, which logs its pid under `.atomizer/`, and its port. */
const SERVER_COMMAND = /server\.js"? (\d+)/;

const isPidName = (name: string): boolean => /^\d+$/.test(name);

const isEntry = (entry: ProcessEntry | null): entry is ProcessEntry => entry !== null;

const isInside = (path: string, root: string): boolean => path === root || path.startsWith(`${root}${sep}`);

const isServerIn = (range: PortRange, commandLine: string): boolean => {
  const match = SERVER_COMMAND.exec(commandLine);
  const port = Number(match?.[1]);

  return port >= range.start && port < range.start + range.size;
};

const procEntry = async (pid: string): Promise<ProcessEntry | null> => {
  try {
    const cmdline = await readFile(`/proc/${pid}/cmdline`, 'utf8');
    const cwd = await readlink(`/proc/${pid}/cwd`);
    const entry: ProcessEntry = { pid: Number(pid), commandLine: cmdline.replaceAll('\0', ' '), cwd };

    return entry;
  } catch {
    return null;
  }
};

/** Linux: `/proc`, which also gives each process's cwd. */
const procProcesses = async (): Promise<ProcessEntry[]> => {
  const names = await readdir('/proc');
  const entries = await Promise.all(names.filter(isPidName).map(procEntry));

  return entries.filter(isEntry);
};

const psEntry = (line: string): ProcessEntry | null => {
  const match = PS_LINE.exec(line);

  if (match === null) return null;

  const entry: ProcessEntry = { pid: Number(match[1]), commandLine: match[2] ?? '', cwd: '' };

  return entry;
};

/** macOS and other unixes without `/proc`. */
const psProcesses = async (): Promise<ProcessEntry[]> => {
  const { stdout } = await execFileAsync('ps', ['-axo', 'pid=,command=']);

  return stdout.split('\n').map(psEntry).filter(isEntry);
};

const fromWindows = (entry: WindowsProcess): ProcessEntry => {
  const converted: ProcessEntry = { pid: entry.pid, commandLine: entry.commandLine, cwd: '' };

  return converted;
};

const listProcesses = async (): Promise<ProcessEntry[]> => {
  const isLinux = process.platform === 'linux';
  const isWindows = process.platform === 'win32';

  if (isLinux) return procProcesses();

  if (!isWindows) return psProcesses();

  const entries = await windowsProcesses();

  return entries.map(fromWindows);
};

/** Whether `pid` runs: signal 0 checks without sending anything. */
export const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);

    return true;
  } catch {
    return false;
  }
};

/**
 * Whether the fixture server of this spec file that logged `pid` still runs. Its command line decides, not the pid alone:
 * Windows can have given the pid of a stopped server to another process.
 */
export const isServerAlive = async (pid: number): Promise<boolean> => {
  const isPidUsed = isAlive(pid);

  // Listing the processes starts a PowerShell on Windows
  if (!isPidUsed) return false;

  const entries = await listProcesses();
  const range = currentPortRange();

  return entries.some((entry): boolean => entry.pid === pid && isServerIn(range, entry.commandLine));
};

/**
 * Pids that belong to `root`: a command line naming its unique dir name, a cwd inside it (Linux), or a fixture server
 * that logged its pid there and still runs (webServer commands use relative paths, so their command lines miss it).
 * A logged pid counts only while its command line runs `server.js` on a port of this spec file. Windows reuses pids soon, and
 * the process that got one can be the server of another spec file.
 */
const workspacePids = async (root: string): Promise<number[]> => {
  const name = basename(root);
  const entries = await listProcesses();
  const loggedPids = await loggedServerPids(root);
  const logged = new Set(loggedPids);
  const range = currentPortRange();
  const isLoggedServer = (entry: ProcessEntry): boolean => logged.has(entry.pid) && isServerIn(range, entry.commandLine);

  const isOwn = (entry: ProcessEntry): boolean =>
    entry.commandLine.includes(name) || isInside(entry.cwd, root) || isLoggedServer(entry);

  const ownPids = entries.filter(isOwn).map((entry): number => entry.pid);
  const pids = new Set(ownPids);

  pids.delete(process.pid);

  return [...pids];
};

/** Kills `pid` and ignores a process that has already exited. */
export const killQuietly = (pid: number): void => {
  try {
    process.kill(pid, 'SIGKILL');
  } catch {
    // the process exited after it was listed
  }
};

/**
 * Kills the supervisor and servers of `root` and waits until they are gone, so their ports are free again. Waiting for
 * the supervisor's own idle shutdown would cost 5 s per workspace.
 */
export const killWorkspaceProcesses = async (root: string): Promise<void> => {
  const deadline = Date.now() + EXIT_TIMEOUT_MS;
  let pids = await workspacePids(root);

  while (pids.length > 0 && Date.now() < deadline) {
    pids.forEach(killQuietly);
    await sleep(POLL_MS);
    pids = await workspacePids(root);
  }
};
