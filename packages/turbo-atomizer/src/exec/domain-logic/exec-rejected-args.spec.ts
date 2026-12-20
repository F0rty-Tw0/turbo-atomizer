import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Runner } from '../../shared/runner/common/runner.type.ts';
import { PLAYWRIGHT_RUNNER_STUB } from '../../shared/runner/test/stubs/runner.stub.ts';
import type { ExecDeps } from '../common/exec-deps.type.ts';
import { runExec } from './exec.ts';

const ARGV = ['tests/a.spec.ts', 'a.spec.ts'];
const TAGGED_TURBO_JSON = '{ "extends": ["//"], "tags": ["atomizer:definitions"], "tasks": {} }\n';
const SKIP_NOTICE =
  'turbo-atomizer: skipped tests/a.spec.ts in the generated package; add --filter=<test package> to avoid scheduling it\n';

const rejectArgs = (): never => {
  throw new Error('--watch is not allowed');
};

const REJECTING_RUNNER: Runner = { ...PLAYWRIGHT_RUNNER_STUB, parseExecArgs: rejectArgs };

describe('FEATURE: exec with args the runner rejects', (): void => {
  const ensureServer = vi.fn<ExecDeps['ensureServer']>();
  const deps: ExecDeps = { atomizerArgs: undefined, ensureServer, runner: REJECTING_RUNNER };
  let packageDir: string;
  let stderrChunks: string[];
  let stdoutChunks: string[];

  const captureStderr = (chunk: string | Uint8Array): boolean => {
    stderrChunks.push(String(chunk));

    return true;
  };

  const captureStdout = (chunk: string | Uint8Array): boolean => {
    stdoutChunks.push(String(chunk));

    return true;
  };

  beforeEach(async (): Promise<void> => {
    packageDir = await mkdtemp(join(tmpdir(), 'atomizer-rejected-args-'));
    stderrChunks = [];
    stdoutChunks = [];
    vi.spyOn(process.stderr, 'write').mockImplementation(captureStderr);
    vi.spyOn(process.stdout, 'write').mockImplementation(captureStdout);
  });

  afterEach(async (): Promise<void> => {
    vi.restoreAllMocks();
    ensureServer.mockClear();
    await rm(packageDir, { force: true, recursive: true });
  });

  describe('GIVEN a test package', (): void => {
    it('WHEN the runner rejects an arg THEN exec exits 1 with only the message of the error, before the server', async (): Promise<void> => {
      const exitCode = await runExec(ARGV, packageDir, deps);

      expect(exitCode).toBe(1);
      expect(stderrChunks.join('')).toBe('turbo-atomizer exec: --watch is not allowed\n');
      expect(ensureServer).not.toHaveBeenCalled();
    });

    it('WHEN exec gets no args THEN it exits 1 with the usage message', async (): Promise<void> => {
      const exitCode = await runExec([], packageDir, { ...deps, runner: PLAYWRIGHT_RUNNER_STUB });

      expect(exitCode).toBe(1);
      expect(stderrChunks.join('')).toBe('turbo-atomizer exec: exec needs <task path> <list line>, got: \n');
    });
  });

  describe('GIVEN the generated package, a turbo.json tagged atomizer:definitions', (): void => {
    it('WHEN the runner rejects an arg THEN exec exits 0 with the skip notice', async (): Promise<void> => {
      await writeFile(join(packageDir, 'turbo.json'), TAGGED_TURBO_JSON);

      const exitCode = await runExec(ARGV, packageDir, deps);

      expect(exitCode).toBe(0);
      expect(stdoutChunks.join('')).toBe(SKIP_NOTICE);
    });
  });
});
