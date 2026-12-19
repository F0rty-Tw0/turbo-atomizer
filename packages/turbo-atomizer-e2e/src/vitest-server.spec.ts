import { beforeAll, describe, expect, it } from 'vitest';

import { E2E_HANG_ENV, TEST_PACKAGE_DIR, VITEST_BASIC_SPECS } from './test/common/fixture-workspace.const.ts';
import type { FixtureCase, FixtureWorkspace, RunningCommand } from './test/common/fixture-workspace.type.ts';
import { isPmSelected } from './test/utils/e2e-env.spec.util.ts';
import { createFixtureWorkspace } from './test/utils/fixture-workspace.spec.util.ts';
import { startPlainVitest } from './test/utils/plain-vitest.spec.util.ts';
import { pollUntil } from './test/utils/poll.spec.util.ts';
import { startCount, startedPids } from './test/utils/server-starts.spec.util.ts';
import { fileTaskId, missedFileTaskIds, summarizedRun } from './test/utils/turbo-summary.spec.util.ts';
import { outputOf } from './test/utils/workspace-command.spec.util.ts';
import { isServerAlive } from './test/utils/workspace-processes.spec.util.ts';

const FIXTURE_CASES: FixtureCase[] = [
  { fixture: 'vitest-basic', pm: 'pnpm' },
  { fixture: 'vitest-basic-npm', pm: 'npm' }
];
const JOURNEYS = FIXTURE_CASES.filter(({ pm }): boolean => isPmSelected(pm));
const ALL_FILE_TASKS = VITEST_BASIC_SPECS.map(fileTaskId);
const ATOMIZER_CONFIG = `${TEST_PACKAGE_DIR}/turbo-atomizer.json`;
const INIT = `turbo-atomizer init --package ${TEST_PACKAGE_DIR}`;
const EXIT_TIMEOUT_MS = 10_000;
// Longer than the limit of a command, so a vitest that never holds a test ends first and its output says why
const HOLD_TIMEOUT_MS = 200_000;
const IS_WINDOWS = process.platform === 'win32';

/** Files that changed since the last commit, as `git status` prints them. */
const changedFiles = async (workspace: FixtureWorkspace): Promise<string> => {
  const status = await workspace.run('git status --porcelain --untracked-files=all');

  return status.stdout.trim();
};

/** True once the web server that logged `pid` has exited; throws when it still runs after the timeout. */
const isGone = async (pid: number): Promise<boolean> => {
  const check = async (): Promise<true | undefined> => {
    const runs = await isServerAlive(pid);

    return runs ? undefined : true;
  };

  return pollUntil(check, EXIT_TIMEOUT_MS, `the exit of web server ${String(pid)}`);
};

/** Waits until a test of `running`, a run with `ATOMIZER_E2E_HANG`, is held open; throws with its output when it ends before that. */
const waitForHeldTest = async (root: string, running: RunningCommand): Promise<void> => {
  const check = async (): Promise<number | undefined> => {
    const [pid] = await startedPids(root, 'holds');

    return pid;
  };

  const failOnEnd = async (): Promise<never> => {
    const result = await running.result;

    throw new Error(`vitest ended before a test was held open\n${outputOf(result)}`);
  };

  await Promise.race([pollUntil(check, HOLD_TIMEOUT_MS, 'a held test'), failOnEnd()]);
};

describe('FEATURE: vitest web servers, init and doctor', (): void => {
  describe.each(JOURNEYS)(
    'GIVEN the $fixture workspace on $pm, walked through one consumer journey in order',
    ({ fixture, pm }): void => {
      let workspace: FixtureWorkspace;

      beforeAll(async (): Promise<() => Promise<void>> => {
        workspace = await createFixtureWorkspace(fixture, pm, `${fixture}-server`);

        return workspace.dispose;
      });

      it('WHEN init finds an atomizer config without a runner THEN it names the runner to set and writes nothing', async (): Promise<void> => {
        await workspace.edit(ATOMIZER_CONFIG, '{}');

        const init = await workspace.run(INIT);
        const config = await workspace.read(ATOMIZER_CONFIG);
        const changed = await changedFiles(workspace);

        await workspace.remove(ATOMIZER_CONFIG);

        expect(init, outputOf(init)).toMatchObject({ exitCode: 1 });
        expect(init.stderr).toContain('"runner": "vitest"');
        expect(config).toBe('{}');
        expect(changed).toBe(`?? ${ATOMIZER_CONFIG}`);
      });

      it('WHEN init gets --runner playwright THEN it names the missing Playwright config and writes nothing', async (): Promise<void> => {
        const init = await workspace.run(`${INIT} --runner playwright`);
        const changed = await changedFiles(workspace);

        expect(init, outputOf(init)).toMatchObject({ exitCode: 1 });
        expect(init.stderr).toContain('looked for playwright.config.*');
        expect(changed).toBe('');
      });

      it('WHEN init has run THEN doctor has no finding', async (): Promise<void> => {
        const init = await workspace.run(INIT);
        const doctor = await workspace.run(`turbo-atomizer doctor --package ${TEST_PACKAGE_DIR}`);

        await workspace.commit('init');

        expect(init, outputOf(init)).toMatchObject({ exitCode: 0 });
        expect(doctor, outputOf(doctor)).toMatchObject({ exitCode: 0 });
        expect(doctor.stdout.trimEnd()).toMatch(/web-e2e: ok$/);
      });

      it('WHEN vitest runs without turbo THEN it starts the web server once and stops it', async (): Promise<void> => {
        const build = await workspace.run('turbo run build');
        const before = await startCount(workspace.root, 'starts');
        const plain = await startPlainVitest(workspace.root, ['run']).result;
        const pids = await startedPids(workspace.root, 'starts');
        const ownPids = pids.slice(before);

        expect(build, outputOf(build)).toMatchObject({ exitCode: 0 });
        expect(plain, outputOf(plain)).toMatchObject({ exitCode: 0 });
        expect(ownPids).toHaveLength(1);
        await expect(Promise.all(ownPids.map(isGone))).resolves.toStrictEqual([true]);
      });

      // Windows has no SIGINT between processes: `process.kill(pid, 'SIGINT')` ends the target at once, and no handler runs
      it.skipIf(IS_WINDOWS)(
        'WHEN a vitest run without turbo gets SIGINT during a test THEN it waits until the web server has stopped and exits 130',
        async (): Promise<void> => {
          const before = await startCount(workspace.root, 'starts');
          const running = startPlainVitest(workspace.root, ['run'], { [E2E_HANG_ENV]: '1' });

          await waitForHeldTest(workspace.root, running);
          process.kill(running.pid, 'SIGINT');

          const result = await running.result;
          const pids = await startedPids(workspace.root, 'starts');
          const ownPids = pids.slice(before);
          const stoppedPids = await startedPids(workspace.root, 'stops');

          expect(result, outputOf(result)).toMatchObject({ exitCode: 130 });
          expect(ownPids).toHaveLength(1);
          // A server that is only killed as vitest exits logs no stop
          expect(stoppedPids).toStrictEqual(expect.arrayContaining(ownPids));
          await expect(Promise.all(ownPids.map(isGone))).resolves.toStrictEqual([true]);
        }
      );

      it('WHEN e2e-ci runs with concurrency 10 THEN all file tasks share one web server', async (): Promise<void> => {
        const before = await startCount(workspace.root, 'starts');
        const run = await summarizedRun(workspace.root, 'turbo run e2e-ci --concurrency=10');
        const after = await startCount(workspace.root, 'starts');

        expect(run.result, outputOf(run.result)).toMatchObject({ exitCode: 0 });
        expect(missedFileTaskIds(run.tasks)).toStrictEqual(ALL_FILE_TASKS);
        expect(after - before).toBe(1);
      });
    }
  );
});
