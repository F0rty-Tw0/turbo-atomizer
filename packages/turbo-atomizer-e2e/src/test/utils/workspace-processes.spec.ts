import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import { beforeEach, describe, expect, it } from 'vitest';

import { currentPortRange } from './free-port.spec.util.ts';
import { isServerAlive, killWorkspaceProcesses } from './workspace-processes.spec.util.ts';

const EXIT_MS = 1_000;

const IDLE_SCRIPT = 'setTimeout(() => {}, 300_000)';

/** Starts an idle node process; `args` land in its command line, and the script ignores them. */
const startIdle = (...args: string[]): ChildProcess => spawn(process.execPath, ['-e', IDLE_SCRIPT, ...args], { stdio: 'ignore' });

/** Whether `exit` settles within `ms`. */
const exitsWithin = async (exit: Promise<unknown>, ms: number): Promise<boolean> => {
  const exited = exit.then((): boolean => true);

  return Promise.race([exited, sleep(ms, false)]);
};

describe('FEATURE: workspace processes', (): void => {
  describe('GIVEN a workspace whose start log holds the pid of a running process', (): void => {
    let root = '';

    const logPid = async (child: ChildProcess): Promise<void> => {
      await mkdir(join(root, '.atomizer'), { recursive: true });
      await writeFile(join(root, '.atomizer', 'starts.log'), `${String(child.pid)}\n`);
    };

    beforeEach(async (): Promise<() => Promise<void>> => {
      root = await mkdtemp(join(tmpdir(), 'ta-e2e-processes-'));

      return async (): Promise<void> => rm(root, { force: true, recursive: true });
    });

    it('WHEN the process is unrelated to the workspace THEN the cleanup leaves it running', async (): Promise<void> => {
      const child = startIdle('unrelated');
      const exit = once(child, 'exit');

      await logPid(child);
      await killWorkspaceProcesses(root);

      const exited = await exitsWithin(exit, EXIT_MS);

      child.kill('SIGKILL');

      expect(exited).toBe(false);
    });

    // Windows soon gives the pid of an exited server to a new process, which can be the server of a spec file that runs in parallel
    it('WHEN the process is the fixture server of another spec file THEN the cleanup leaves it running', async (): Promise<void> => {
      const { size, start } = currentPortRange();
      const child = startIdle('server.js', String(start + size));
      const exit = once(child, 'exit');

      await logPid(child);
      await killWorkspaceProcesses(root);

      const exited = await exitsWithin(exit, EXIT_MS);

      child.kill('SIGKILL');

      expect(exited).toBe(false);
    });

    it('WHEN the process is a fixture server of this spec file THEN the cleanup kills it', async (): Promise<void> => {
      const { start } = currentPortRange();
      const child = startIdle('server.js', String(start));
      const exit = once(child, 'exit');

      await logPid(child);
      await killWorkspaceProcesses(root);

      const exited = await exitsWithin(exit, EXIT_MS);

      child.kill('SIGKILL');

      expect(exited).toBe(true);
    });
  });

  describe('GIVEN the pid that a fixture server of this spec file logged', (): void => {
    it('WHEN that server still runs THEN it is alive', async (): Promise<void> => {
      const { start } = currentPortRange();
      const child = startIdle('server.js', String(start));
      const alive = await isServerAlive(child.pid ?? 0);

      child.kill('SIGKILL');

      expect(alive).toBe(true);
    });

    it('WHEN the server has exited THEN it is not alive', async (): Promise<void> => {
      const { start } = currentPortRange();
      const child = startIdle('server.js', String(start));
      const exit = once(child, 'exit');

      child.kill('SIGKILL');
      await exit;

      const alive = await isServerAlive(child.pid ?? 0);

      expect(alive).toBe(false);
    });

    it('WHEN another process has the pid now THEN the server is not alive', async (): Promise<void> => {
      const child = startIdle('unrelated');
      const alive = await isServerAlive(child.pid ?? 0);

      child.kill('SIGKILL');

      expect(alive).toBe(false);
    });
  });
});
