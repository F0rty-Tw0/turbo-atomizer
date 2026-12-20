import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Runner } from '../../shared/runner/common/runner.type.ts';
import { getRunner } from '../../shared/runner/domain-logic/runner-registry.ts';
import { PLAYWRIGHT_RUNNER_STUB, RUNNER_ENTRIES_STUB } from '../../shared/runner/test/stubs/runner.stub.ts';
import type { ServerLease } from '../../shared/server/common/server-lease.type.ts';
import type { FixtureCopy } from '../../test/common/fixture-copy.type.ts';
import { copyFixture } from '../../test/utils/fixture-copy.spec.util.ts';
import type { ExecDeps } from '../common/exec-deps.type.ts';
import { runExec } from './exec.ts';

const RUN_TIMEOUT_MS = 60_000;
const PASS_SPEC = 'src/pass.spec.ts';
const RUNNER_FLAG = '--atomizer-runner=vitest';
const TAGGED_TURBO_JSON = '{ "extends": ["//"], "tags": ["atomizer:definitions"], "tasks": {} }\n';
const SKIP_NOTICE =
  'turbo-atomizer: skipped src/pass.spec.ts in the generated package; add --filter=<test package> to avoid scheduling it\n';

const argvOf = (path: string, ...args: string[]): string[] => [path, path, '--config=vitest.config.ts', RUNNER_FLAG, ...args];

describe('FEATURE: exec with vitest', (): void => {
  let copy: FixtureCopy;
  let packageDir: string;
  let emptyDir: string;
  let calls: string[][];
  let stderrChunks: string[];
  let stdoutChunks: string[];
  let restoreOutput: () => void;

  const captureStderr = (chunk: string | Uint8Array): boolean => {
    stderrChunks.push(String(chunk));

    return true;
  };

  const captureStdout = (chunk: string | Uint8Array): boolean => {
    stdoutChunks.push(String(chunk));

    return true;
  };

  const release = (): void => {
    calls.push(['release']);
  };

  const ensureServer = async (leasedDir: string, configFile: string): Promise<ServerLease> => {
    const lease: ServerLease = { env: {}, release };

    calls.push(['ensureServer', leasedDir, configFile]);

    return Promise.resolve(lease);
  };

  const depsOf = (runner: Runner, atomizerArgs?: string): ExecDeps => {
    const deps: ExecDeps = { atomizerArgs, ensureServer, runner };

    return deps;
  };

  const vitestRunner = getRunner('vitest', RUNNER_ENTRIES_STUB);

  beforeAll(async (): Promise<void> => {
    copy = await copyFixture('vitest-run');
    packageDir = join(copy.directory, 'apps/unit');
    emptyDir = await mkdtemp(join(tmpdir(), 'atomizer-no-config-'));
  });

  afterAll(async (): Promise<void> => {
    await copy.dispose();
    await rm(emptyDir, { force: true, recursive: true });
  });

  beforeEach((): void => {
    const stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(captureStderr);
    const stdoutSpy = vi.spyOn(process.stdout, 'write').mockImplementation(captureStdout);

    calls = [];
    stderrChunks = [];
    stdoutChunks = [];
    restoreOutput = (): void => {
      stderrSpy.mockRestore();
      stdoutSpy.mockRestore();
    };
  });

  afterEach((): void => {
    restoreOutput();
  });

  describe('GIVEN the test package', (): void => {
    it(
      'WHEN exec runs a passing spec THEN it exits 0, writes the blob and releases the server',
      async (): Promise<void> => {
        const exitCode = await runExec(argvOf(PASS_SPEC), packageDir, depsOf(vitestRunner));
        const hasBlob = existsSync(join(packageDir, '.atomizer/src-pass-spec-ts-78d4c9/blob.json'));

        expect(exitCode).toBe(0);
        expect(hasBlob).toBe(true);
        expect(calls).toStrictEqual([['ensureServer', packageDir, 'vitest.config.ts'], ['release']]);
      },
      RUN_TIMEOUT_MS
    );

    it(
      'WHEN exec runs a failing spec THEN it exits 1 and releases the server',
      async (): Promise<void> => {
        const exitCode = await runExec(argvOf('src/fail.spec.ts'), packageDir, depsOf(vitestRunner));

        expect(exitCode).toBe(1);
        expect(calls.at(-1)).toStrictEqual(['release']);
      },
      RUN_TIMEOUT_MS
    );

    it('WHEN a forwarded arg is not accepted THEN exec exits 1 naming it, before the server', async (): Promise<void> => {
      const exitCode = await runExec(argvOf(PASS_SPEC, '--grep', '@smoke'), packageDir, depsOf(vitestRunner));
      const stderr = stderrChunks.join('');

      expect(exitCode).toBe(1);
      expect(stderr).toContain('"--grep"');
      expect(calls).toStrictEqual([]);
    });

    it('WHEN TURBO_ATOMIZER_ARGS holds a flag only sync may write THEN exec exits 1 naming it, before the server', async (): Promise<void> => {
      const deps = depsOf(vitestRunner, '["--fail-on-flaky-tests"]');

      const exitCode = await runExec(argvOf(PASS_SPEC), packageDir, deps);
      const stderr = stderrChunks.join('');

      expect(exitCode).toBe(1);
      expect(stderr).toContain('"--fail-on-flaky-tests"');
      expect(calls).toStrictEqual([]);
    });

    it('WHEN the spec does not exist THEN exec exits 1 and asks for sync, before the server', async (): Promise<void> => {
      const exitCode = await runExec(argvOf('src/gone.spec.ts'), packageDir, depsOf(vitestRunner));
      const stderr = stderrChunks.join('');

      expect(exitCode).toBe(1);
      expect(stderr).toContain('src/gone.spec.ts does not exist; run turbo-atomizer sync');
      expect(calls).toStrictEqual([]);
    });
  });

  describe('GIVEN the generated package: no vitest config and a turbo.json tagged atomizer:definitions', (): void => {
    it('WHEN exec runs THEN it exits 0 and prints the skip notice', async (): Promise<void> => {
      const atomsDir = join(copy.directory, 'tools/unit-atoms');

      await mkdir(atomsDir, { recursive: true });
      await writeFile(join(atomsDir, 'turbo.json'), TAGGED_TURBO_JSON);

      const exitCode = await runExec(argvOf(PASS_SPEC), atomsDir, depsOf(vitestRunner));

      expect(exitCode).toBe(0);
      expect(stdoutChunks.join('')).toBe(SKIP_NOTICE);
      expect(calls).toStrictEqual([]);
    });
  });

  describe('GIVEN an empty cwd', (): void => {
    it('WHEN exec runs with the vitest runner THEN it exits 1 and names vitest', async (): Promise<void> => {
      const exitCode = await runExec(argvOf(PASS_SPEC), emptyDir, depsOf(vitestRunner));
      const stderr = stderrChunks.join('');

      expect(exitCode).toBe(1);
      expect(stderr).toBe(`turbo-atomizer exec: no vitest config in ${emptyDir}; run from the test package\n`);
    });

    it('WHEN exec runs with the Playwright runner THEN it exits 1 and names Playwright', async (): Promise<void> => {
      const argv = ['tests/a.spec.ts', 'a.spec.ts', '--config=playwright.config.ts'];

      const exitCode = await runExec(argv, emptyDir, depsOf(PLAYWRIGHT_RUNNER_STUB));
      const stderr = stderrChunks.join('');

      expect(exitCode).toBe(1);
      expect(stderr).toBe(`turbo-atomizer exec: no Playwright config in ${emptyDir}; run from the test package\n`);
    });
  });

  describe('GIVEN a Playwright package and a runner flag forwarded through turbo', (): void => {
    let playwrightCopy: FixtureCopy;
    let playwrightDir: string;

    beforeAll(async (): Promise<void> => {
      playwrightCopy = await copyFixture('basic');
      playwrightDir = join(playwrightCopy.directory, 'apps/e2e');
    });

    afterAll(async (): Promise<void> => {
      await playwrightCopy.dispose();
    });

    it('WHEN exec runs without --config THEN it exits 1 for want of a vitest config, before the server', async (): Promise<void> => {
      const argv = ['tests/a.spec.ts', 'a.spec.ts', RUNNER_FLAG];

      const exitCode = await runExec(argv, playwrightDir, depsOf(vitestRunner));
      const stderr = stderrChunks.join('');

      expect(exitCode).toBe(1);
      expect(stderr).toBe(`turbo-atomizer exec: no vitest config in ${playwrightDir}; run from the test package\n`);
      expect(calls).toStrictEqual([]);
    });
  });
});
