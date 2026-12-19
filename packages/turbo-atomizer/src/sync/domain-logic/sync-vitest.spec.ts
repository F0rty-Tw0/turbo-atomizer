import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { syncPackage } from './sync.ts';
import { RUNNER_ENTRIES_STUB } from '../../shared/runner/test/stubs/runner.stub.ts';
import type { FixtureCopy } from '../../test/common/fixture-copy.type.ts';
import { copyFixture } from '../../test/utils/fixture-copy.spec.util.ts';
import type { TurboTaskDefinition } from '../common/atom-task.type.ts';
import { readGeneratedTasks } from '../test/utils/generated-turbo-json.spec.util.ts';

type GeneratedTasks = Record<string, TurboTaskDefinition>;

const LIST_TIMEOUT_MS = 60_000;
const FILE_TASK = 'e2e-ci--src/pass.spec.ts';
const CARRIER_TASK = 'e2e-ci-src--src/pass.spec.ts';

describe('FEATURE: sync one vitest package', (): void => {
  let copy: FixtureCopy;
  let packageDir: string;

  const syncedTasks = async (): Promise<GeneratedTasks> => {
    await syncPackage(packageDir, { check: false, entries: RUNNER_ENTRIES_STUB });

    return readGeneratedTasks(join(copy.directory, 'tools/unit-atoms/turbo.json'));
  };

  const writeAtomizerConfig = async (config: Record<string, unknown>): Promise<void> => {
    const text = JSON.stringify(config);

    await writeFile(join(packageDir, 'turbo-atomizer.json'), text);
  };

  beforeEach(async (): Promise<void> => {
    copy = await copyFixture('vitest');
    packageDir = join(copy.directory, 'apps/unit');
  });

  afterEach(async (): Promise<void> => {
    await copy.dispose();
  });

  describe('GIVEN a copy of the vitest fixture', (): void => {
    it(
      'WHEN it is synced THEN each spec has one file task, also the one two projects share',
      async (): Promise<void> => {
        const tasks = await syncedTasks();
        const fileTaskNames = Object.keys(tasks).filter((name): boolean => name.startsWith('e2e-ci--src/'));

        expect(fileTaskNames).toStrictEqual([
          'e2e-ci--src/both.spec.ts',
          'e2e-ci--src/nested/deep.spec.ts',
          'e2e-ci--src/pass.spec.ts'
        ]);
      },
      LIST_TIMEOUT_MS
    );

    it(
      'WHEN it is synced THEN a file task runs exec with the vitest config and the runner flag',
      async (): Promise<void> => {
        const tasks = await syncedTasks();

        expect(tasks[FILE_TASK]).toMatchObject({
          command: [
            'node',
            '-e',
            "require('turbo-atomizer/exec')",
            'src/pass.spec.ts',
            'src/pass.spec.ts',
            '--config=vitest.config.ts',
            '--atomizer-runner=vitest'
          ],
          inputs: [
            '$TURBO_DEFAULT$',
            '!**/*.{spec,test}.{ts,tsx,js,jsx,mts,cts,mjs,cjs}',
            '!**/__snapshots__/**/*.snap',
            '!turbo-atomizer.json'
          ],
          outputs: ['.atomizer/src-pass-spec-ts-78d4c9/**', '!.atomizer/src-pass-spec-ts-78d4c9/test-results/**']
        });
      },
      LIST_TIMEOUT_MS
    );

    it(
      'WHEN it is synced THEN the carrier brings in the spec and its own snapshot file',
      async (): Promise<void> => {
        const tasks = await syncedTasks();

        expect(tasks[CARRIER_TASK]?.inputs).toStrictEqual(['src/pass.spec.ts', 'src/__snapshots__/pass.spec.ts.snap']);
      },
      LIST_TIMEOUT_MS
    );
  });

  describe('GIVEN a config with failOnFlaky', (): void => {
    it(
      'WHEN it is synced THEN the runner flag stays last',
      async (): Promise<void> => {
        await writeAtomizerConfig({ runner: 'vitest', failOnFlaky: true });

        const tasks = await syncedTasks();
        const command = tasks[FILE_TASK]?.command;

        expect(command?.slice(-3)).toStrictEqual(['--config=vitest.config.ts', '--fail-on-flaky-tests', '--atomizer-runner=vitest']);
      },
      LIST_TIMEOUT_MS
    );
  });

  describe('GIVEN a vitest config that sets resolveSnapshotPath', (): void => {
    it(
      'WHEN it is synced THEN the snapshots are shared: no file task excludes them and no carrier lists one',
      async (): Promise<void> => {
        await writeAtomizerConfig({ runner: 'vitest', vitestConfig: 'facts.config.ts' });

        const tasks = await syncedTasks();

        expect(tasks[FILE_TASK]?.inputs).not.toContain('!**/__snapshots__/**/*.snap');
        expect(tasks[CARRIER_TASK]?.inputs).toStrictEqual(['src/pass.spec.ts']);
      },
      LIST_TIMEOUT_MS
    );
  });
});
