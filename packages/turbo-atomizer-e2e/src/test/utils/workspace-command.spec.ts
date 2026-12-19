import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runningCommandOf } from './workspace-command.spec.util.ts';
import { isAlive } from './workspace-processes.spec.util.ts';

const LIMIT_MS = 5_000;

const HANGING_SCRIPT = `console.log('said before it hung'); setInterval(() => undefined, 1_000);`;

describe('FEATURE: fixture workspace commands', (): void => {
  let root: string;

  beforeEach(async (): Promise<void> => {
    root = await mkdtemp(join(tmpdir(), 'ta-e2e-command-'));
  });

  afterEach(async (): Promise<void> => rm(root, { force: true, recursive: true }));

  it('GIVEN a command that does not end WHEN its limit has passed THEN it is killed and its output is returned', async (): Promise<void> => {
    const child = spawn(process.execPath, ['-e', HANGING_SCRIPT], { stdio: ['ignore', 'pipe', 'pipe'] });
    const running = runningCommandOf(child, root, LIMIT_MS);
    const result = await running.result;

    expect(result).toMatchObject({ exitCode: 124, stdout: 'said before it hung\n' });
    expect(result.stderr).toContain('killed after 5000 ms');
    expect(isAlive(running.pid)).toBe(false);
  }, 20_000);
});
