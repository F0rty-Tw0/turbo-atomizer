import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { resetSlugDir } from '../../../exec/data-access/slug-dir.store.ts';
import { toAtomSlug } from '../../../sync/utils/atom-slug.util.ts';
import type { FixtureCopy } from '../../../test/common/fixture-copy.type.ts';
import { copyFixture } from '../../../test/utils/fixture-copy.spec.util.ts';
import type { FileRun, RunnerExecArgs } from '../../runner/common/runner.type.ts';
import { RUNNER_ENTRIES_STUB } from '../../runner/test/stubs/runner.stub.ts';
import { runVitestFile } from './vitest-run.process.ts';

const RUN_TIMEOUT_MS = 60_000;
const CONFIG_FILE = 'vitest.config.ts';
const entry = RUNNER_ENTRIES_STUB.vitestRun;

describe('FEATURE: vitest run process', (): void => {
  let fixture: FixtureCopy;
  let packageDir: string;

  const fileRunOf = async (
    taskPath: string,
    leaseEnv: Record<string, string>,
    userArgs: Partial<RunnerExecArgs> = {}
  ): Promise<FileRun> => {
    const paths = await resetSlugDir(packageDir, toAtomSlug(taskPath), 'blob.json');
    const args: RunnerExecArgs = {
      configFile: CONFIG_FILE,
      failOnFlaky: false,
      forwardedReporters: [],
      hasFilter: false,
      listLine: taskPath,
      needsBlob: false,
      runnerArgs: [],
      taskPath,
      ...userArgs
    };
    const run: FileRun = { args, configFile: CONFIG_FILE, leaseEnv, packageDir, paths };

    return run;
  };

  beforeAll(async (): Promise<void> => {
    fixture = await copyFixture('vitest-run');
    packageDir = join(fixture.directory, 'apps/unit');
  });

  afterAll(async (): Promise<void> => {
    await fixture.dispose();
  });

  describe('GIVEN a spec that needs an env var of the server lease', (): void => {
    it(
      'WHEN the lease has it THEN the exit code is 0',
      async (): Promise<void> => {
        const run = await fileRunOf('src/lease.spec.ts', { LEASED: 'yes' });

        const exitCode = await runVitestFile(entry, run);

        expect(exitCode).toBe(0);
      },
      RUN_TIMEOUT_MS
    );

    it(
      'WHEN the lease is empty THEN the exit code is 1',
      async (): Promise<void> => {
        const run = await fileRunOf('src/lease.spec.ts', {});

        const exitCode = await runVitestFile(entry, run);

        expect(exitCode).toBe(1);
      },
      RUN_TIMEOUT_MS
    );
  });

  describe('GIVEN args of the user', (): void => {
    it(
      'WHEN failOnFlaky is on and a test is flaky THEN the exit code is 1',
      async (): Promise<void> => {
        const run = await fileRunOf('src/flaky.spec.ts', {}, { failOnFlaky: true });

        const exitCode = await runVitestFile(entry, run);

        expect(exitCode).toBe(1);
      },
      RUN_TIMEOUT_MS
    );

    it(
      'WHEN a name filter skips the failing test THEN the exit code is 0',
      async (): Promise<void> => {
        const run = await fileRunOf('src/fail.spec.ts', {}, { runnerArgs: ['-t', 'zzz-no-match'] });

        const exitCode = await runVitestFile(entry, run);

        expect(exitCode).toBe(0);
      },
      RUN_TIMEOUT_MS
    );

    it(
      'WHEN a reporter is added THEN it runs',
      async (): Promise<void> => {
        const run = await fileRunOf('src/pass.spec.ts', {}, { forwardedReporters: ['./marker-reporter.ts'] });

        await runVitestFile(entry, run);

        expect(existsSync(join(packageDir, 'reporter-ran'))).toBe(true);
      },
      RUN_TIMEOUT_MS
    );
  });

  describe('GIVEN a spec that never ends', (): void => {
    it(
      'WHEN SIGTERM reaches the process THEN the exit code is 143 and the forwarder is removed',
      async (): Promise<void> => {
        const listenersBefore = process.listeners('SIGTERM');
        const run = await fileRunOf('src/hang.spec.ts', {});
        const startedFile = join(packageDir, 'started');

        const pending = runVitestFile(entry, run);

        await vi.waitUntil((): boolean => existsSync(startedFile), { interval: 50, timeout: RUN_TIMEOUT_MS / 2 });

        const isNewListener = (listener: NodeJS.SignalsListener): boolean => !listenersBefore.includes(listener);
        const forward = process.listeners('SIGTERM').find(isNewListener);

        forward?.('SIGTERM');

        const exitCode = await pending;

        expect(exitCode).toBe(143);
        expect(process.listeners('SIGTERM')).toStrictEqual(listenersBefore);
      },
      RUN_TIMEOUT_MS
    );
  });
});
