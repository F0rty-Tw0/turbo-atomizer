import { join } from 'node:path';

import { beforeAll, describe, expect, it } from 'vitest';

import {
  ATOMS_TURBO_JSON,
  FAIL_TOGGLE_ENV,
  TEST_PACKAGE_DIR,
  TURBO_ATOMIZER_ARGS_ENV,
  VITEST_BASIC_SPECS
} from './test/common/fixture-workspace.const.ts';
import type { FixtureCase, FixtureWorkspace, RunResult } from './test/common/fixture-workspace.type.ts';
import { isPmSelected } from './test/utils/e2e-env.spec.util.ts';
import { createFixtureWorkspace } from './test/utils/fixture-workspace.spec.util.ts';
import { startPlainVitest } from './test/utils/plain-vitest.spec.util.ts';
import { startCount } from './test/utils/server-starts.spec.util.ts';
import {
  failedFileTaskIds,
  fileTaskId,
  missedFileTaskIds,
  missedTaskIds,
  summarizedRun
} from './test/utils/turbo-summary.spec.util.ts';
import { reportedFiles, reportedTests, slugReportFiles } from './test/utils/vitest-report.spec.util.ts';
import { outputOf } from './test/utils/workspace-command.spec.util.ts';

const FIXTURE_CASES: FixtureCase[] = [
  { fixture: 'vitest-basic', pm: 'pnpm' },
  { fixture: 'vitest-basic-npm', pm: 'npm' }
];
const JOURNEYS = FIXTURE_CASES.filter(({ pm }): boolean => isPmSelected(pm));
const E2E = 'turbo run e2e-ci';
/** A failed file task then does not stop the others, which would leave them out of the run summary. */
const E2E_PAST_FAILURES = `${E2E} --continue=dependencies-successful`;
const ALL_FILE_TASKS = VITEST_BASIC_SPECS.map(fileTaskId);
/** What `turbo run e2e-ci` runs in vitest-basic: one file task and one carrier per spec, plus `web#build`. */
const EVERY_TASK_COUNT = 2 * VITEST_BASIC_SPECS.length + 1;
const A_SPEC = `${TEST_PACKAGE_DIR}/src/a.spec.ts`;
const TOGGLE_SPEC = `${TEST_PACKAGE_DIR}/src/toggle.spec.ts`;
const HEADING_SNAPSHOT = `${TEST_PACKAGE_DIR}/src/__snapshots__/heading.txt`;
/** Where the config puts the JSON report: of a run without turbo, and of `merge-reports`. */
const JSON_REPORT = 'merged-report/report.json';

/** Runs `merge-reports` after removing the report of an earlier case, so that a merge that writes none is noticed. */
const mergeReports = async (workspace: FixtureWorkspace): Promise<RunResult> => {
  await workspace.remove(`${TEST_PACKAGE_DIR}/merged-report`);

  return workspace.run(`turbo-atomizer merge-reports --package ${TEST_PACKAGE_DIR}`);
};

describe('FEATURE: vitest file tasks', (): void => {
  describe.each(JOURNEYS)(
    'GIVEN the $fixture workspace on $pm, walked through one consumer journey in order',
    ({ fixture, pm }): void => {
      let workspace: FixtureWorkspace;
      let packageDir: string;
      let plainTests: string[];

      beforeAll(async (): Promise<() => Promise<void>> => {
        workspace = await createFixtureWorkspace(fixture, pm);
        packageDir = join(workspace.root, TEST_PACKAGE_DIR);

        return workspace.dispose;
      });

      it('WHEN init runs THEN it picks vitest and syncs one task per spec file', async (): Promise<void> => {
        const init = await workspace.run(`turbo-atomizer init --package ${TEST_PACKAGE_DIR}`);
        const check = await workspace.run('turbo-atomizer sync --check');

        expect(init, outputOf(init)).toMatchObject({ exitCode: 0 });
        expect(check, outputOf(check)).toMatchObject({ exitCode: 0 });

        const configText = await workspace.read(`${TEST_PACKAGE_DIR}/turbo-atomizer.json`);
        const config: unknown = JSON.parse(configText);
        const atoms = await workspace.read(ATOMS_TURBO_JSON);
        const specsWithoutTask = VITEST_BASIC_SPECS.filter((spec): boolean => !atoms.includes(`"e2e-ci--${spec}"`));

        await workspace.commit('init');

        expect(config).toMatchObject({ runner: 'vitest' });
        expect(specsWithoutTask).toStrictEqual([]);
        expect(atoms).toContain('--atomizer-runner=vitest');
      });

      it('WHEN the app is built and vitest runs without turbo THEN it passes and reports every spec file', async (): Promise<void> => {
        const build = await workspace.run('turbo run build');
        const plain = await startPlainVitest(workspace.root, ['run']).result;

        expect(build, outputOf(build)).toMatchObject({ exitCode: 0 });
        expect(plain, outputOf(plain)).toMatchObject({ exitCode: 0 });

        const reportPath = join(packageDir, JSON_REPORT);
        const files = await reportedFiles(reportPath, packageDir);

        plainTests = await reportedTests(reportPath, packageDir);

        expect(files).toStrictEqual(VITEST_BASIC_SPECS);
        expect(plainTests).toHaveLength(VITEST_BASIC_SPECS.length);
      });

      it('WHEN e2e-ci runs the first time THEN every file task passes and ends, although its global setup left a timer open', async (): Promise<void> => {
        const setupsBefore = await startCount(workspace.root, 'setups');
        const run = await summarizedRun(workspace.root, E2E);
        const setups = await startCount(workspace.root, 'setups');

        expect(run.result, outputOf(run.result)).toMatchObject({ exitCode: 0 });
        expect(missedFileTaskIds(run.tasks)).toStrictEqual(ALL_FILE_TASKS);
        expect(run.tasks).toHaveLength(EVERY_TASK_COUNT);
        expect(setups - setupsBefore).toBeGreaterThanOrEqual(VITEST_BASIC_SPECS.length);
      });

      it('WHEN the report of each file task is read THEN it holds only its own file, also for src/a.spec.ts and foo/src/a.spec.ts', async (): Promise<void> => {
        const reports = await slugReportFiles(packageDir);
        const sortedReports = reports.toSorted((left, right): number => left.join().localeCompare(right.join()));
        const ownFiles = VITEST_BASIC_SPECS.map((spec): string[] => [spec]);

        expect(sortedReports).toStrictEqual(ownFiles);
      });

      it('WHEN the outputs are deleted and e2e-ci replays from cache THEN merge-reports lists the same tests as the run without turbo', async (): Promise<void> => {
        await workspace.remove(`${TEST_PACKAGE_DIR}/.atomizer`);

        const replay = await summarizedRun(workspace.root, E2E);
        const merge = await mergeReports(workspace);

        expect(replay.result, outputOf(replay.result)).toMatchObject({ exitCode: 0 });
        expect(missedTaskIds(replay.tasks)).toStrictEqual([]);
        expect(merge, outputOf(merge)).toMatchObject({ exitCode: 0 });
        expect(merge.stderr).not.toContain('left a blob report');

        const mergedTests = await reportedTests(join(packageDir, JSON_REPORT), packageDir);

        expect(mergedTests).toStrictEqual(plainTests);
      });

      it('WHEN one spec is edited THEN only its file task runs', async (): Promise<void> => {
        const spec = await workspace.read(A_SPEC);

        await workspace.edit(A_SPEC, `${spec}// edited\n`);

        const run = await summarizedRun(workspace.root, E2E);

        expect(run.result, outputOf(run.result)).toMatchObject({ exitCode: 0 });
        expect(missedFileTaskIds(run.tasks)).toStrictEqual([fileTaskId('src/a.spec.ts')]);
      });

      it('WHEN a toMatchFileSnapshot file no longer matches THEN only the spec that compares it fails', async (): Promise<void> => {
        const snapshot = await workspace.read(HEADING_SNAPSHOT);

        await workspace.edit(HEADING_SNAPSHOT, 'Other heading');

        // vitest writes no snapshot when CI is set, so a local run and a CI run behave the same
        const run = await summarizedRun(workspace.root, E2E_PAST_FAILURES, { CI: '1' });

        await workspace.edit(HEADING_SNAPSHOT, snapshot);

        expect(run.result, outputOf(run.result)).toMatchObject({ exitCode: 1 });
        expect(failedFileTaskIds(run.tasks)).toStrictEqual([fileTaskId('src/page.spec.ts')]);
      });

      it('WHEN one spec fails THEN only its file task fails, and merge-reports exits 1 with every file in the report', async (): Promise<void> => {
        const spec = await workspace.read(TOGGLE_SPEC);

        await workspace.edit(TOGGLE_SPEC, `${spec}// edited\n`);

        const run = await summarizedRun(workspace.root, E2E_PAST_FAILURES, { [FAIL_TOGGLE_ENV]: '1' });
        const merge = await mergeReports(workspace);

        expect(run.result, outputOf(run.result)).toMatchObject({ exitCode: 1 });
        expect(failedFileTaskIds(run.tasks)).toStrictEqual([fileTaskId('src/toggle.spec.ts')]);
        expect(merge, outputOf(merge)).toMatchObject({ exitCode: 1 });

        const mergedFiles = await reportedFiles(join(packageDir, JSON_REPORT), packageDir);

        expect(mergedFiles).toStrictEqual(VITEST_BASIC_SPECS);
      });

      it('WHEN the failed run is repeated and the spec passes THEN only its file task runs, and merge-reports exits 0', async (): Promise<void> => {
        const run = await summarizedRun(workspace.root, E2E_PAST_FAILURES);
        const merge = await mergeReports(workspace);

        expect(run.result, outputOf(run.result)).toMatchObject({ exitCode: 0 });
        expect(missedFileTaskIds(run.tasks)).toStrictEqual([fileTaskId('src/toggle.spec.ts')]);
        expect(merge, outputOf(merge)).toMatchObject({ exitCode: 0 });
      });

      it('WHEN TURBO_ATOMIZER_ARGS holds a flag that is not for vitest THEN every file task fails and names it', async (): Promise<void> => {
        const run = await summarizedRun(workspace.root, E2E_PAST_FAILURES, { [TURBO_ATOMIZER_ARGS_ENV]: '--grep @smoke' });

        expect(run.result, outputOf(run.result)).toMatchObject({ exitCode: 1 });
        expect(failedFileTaskIds(run.tasks)).toStrictEqual(ALL_FILE_TASKS);
        expect(outputOf(run.result)).toContain('"--grep"');
      });

      it('WHEN TURBO_ATOMIZER_ARGS holds --project=main THEN the file of the other project passes without a test and is not in the merged report', async (): Promise<void> => {
        const run = await summarizedRun(workspace.root, E2E, { [TURBO_ATOMIZER_ARGS_ENV]: '--project=main' });
        const merge = await mergeReports(workspace);

        expect(run.result, outputOf(run.result)).toMatchObject({ exitCode: 0 });
        expect(missedFileTaskIds(run.tasks)).toStrictEqual(ALL_FILE_TASKS);
        expect(merge, outputOf(merge)).toMatchObject({ exitCode: 0 });

        const mergedTests = await reportedTests(join(packageDir, JSON_REPORT), packageDir);
        const mainTests = plainTests.filter((test): boolean => !test.startsWith('side/'));

        expect(mergedTests).toStrictEqual(mainTests);
      });
    }
  );
});
