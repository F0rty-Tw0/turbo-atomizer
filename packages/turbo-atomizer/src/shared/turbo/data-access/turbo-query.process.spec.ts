import { appendFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { FixtureCopy } from '../../../test/common/fixture-copy.type.ts';
import { TurboQueryException } from '../common/turbo-query.exception.ts';
import type { PackageTasks } from '../common/turbo-query.type.ts';
import { commitEdits, commitQueryWorkspace, copyQueryWorkspace, stubLocalScmBase } from '../test/utils/query-workspace.spec.util.ts';
import { turboQueryAffectedTasks, turboQueryFileDeps, turboQueryPackageTasks } from './turbo-query.process.ts';

describe('FEATURE: turbo query process', (): void => {
  describe('GIVEN a workspace where a spec imports a helper, an outside file, a node_modules package and a missing package', (): void => {
    let workspace: FixtureCopy;

    beforeEach(async (): Promise<void> => {
      workspace = await copyQueryWorkspace();
    });

    afterEach(async (): Promise<void> => {
      await workspace.dispose();
    });

    it('WHEN the spec file dependencies are queried THEN only workspace files are returned', async (): Promise<void> => {
      const files = await turboQueryFileDeps(workspace.directory, 'apps/web-e2e/tests/a.spec.ts');

      expect(files).toStrictEqual(['apps/web-e2e/helpers/h.ts', 'shared/x.ts']);
    });

    it('WHEN a missing file is queried THEN a turbo query exception is thrown', async (): Promise<void> => {
      const query = turboQueryFileDeps(workspace.directory, 'apps/web-e2e/tests/missing.spec.ts');

      await expect(query).rejects.toThrow(TurboQueryException);
    });

    it('WHEN the test package tasks are queried THEN each workspace dependency is listed with its tasks', async (): Promise<void> => {
      const web: PackageTasks = { name: 'web', dir: 'apps/web', tasks: ['build', 'start'] };

      const dependencies = await turboQueryPackageTasks(workspace.directory, 'web-e2e');

      expect(dependencies).toStrictEqual([web]);
    });

    it('WHEN a package without workspace dependencies is queried THEN the root package is not listed', async (): Promise<void> => {
      const dependencies = await turboQueryPackageTasks(workspace.directory, 'lone');

      expect(dependencies).toStrictEqual([]);
    });

    it('WHEN an unknown package is queried THEN a turbo query exception is thrown', async (): Promise<void> => {
      const query = turboQueryPackageTasks(workspace.directory, 'unknown');

      await expect(query).rejects.toThrow(TurboQueryException);
    });
  });

  describe('GIVEN a committed git workspace whose test package has two tagged file tasks', (): void => {
    let workspace: FixtureCopy;

    beforeEach(async (): Promise<void> => {
      stubLocalScmBase();
      workspace = await copyQueryWorkspace();
      await commitQueryWorkspace(workspace);
    });

    afterEach(async (): Promise<void> => {
      vi.unstubAllEnvs();
      await workspace.dispose();
    });

    it('WHEN nothing changed THEN no affected task is returned', async (): Promise<void> => {
      const tasks = await turboQueryAffectedTasks(workspace.directory, 'e2e-ci');

      expect(tasks).toStrictEqual([]);
    });

    it('WHEN one spec changed THEN only its file task and the carrier it depends on are returned by full name', async (): Promise<void> => {
      const fileAndCarrier = ['web-e2e#e2e-ci--tests/a.spec.ts', 'web-e2e#e2e-ci-src--tests/a.spec.ts'];

      await appendFile(join(workspace.directory, 'apps/web-e2e/tests/a.spec.ts'), '// edit\n');

      const tasks = await turboQueryAffectedTasks(workspace.directory, 'e2e-ci');

      expect(tasks).toStrictEqual(expect.arrayContaining(fileAndCarrier));
      expect(tasks).toHaveLength(2);
    });

    it('WHEN one spec changed THEN its carrier is the affected carrier task, since the carrier holds the spec as input', async (): Promise<void> => {
      await appendFile(join(workspace.directory, 'apps/web-e2e/tests/a.spec.ts'), '// edit\n');

      const carriers = await turboQueryAffectedTasks(workspace.directory, 'carrier');

      expect(carriers).toStrictEqual(['web-e2e#e2e-ci-src--tests/a.spec.ts']);
    });

    it('WHEN a spec changed but another task group is queried THEN no task is returned', async (): Promise<void> => {
      await appendFile(join(workspace.directory, 'apps/web-e2e/tests/a.spec.ts'), '// edit\n');

      const tasks = await turboQueryAffectedTasks(workspace.directory, 'smoke');

      expect(tasks).toStrictEqual([]);
    });

    describe('AND a commit on the default branch that edits one spec', (): void => {
      const fileAndCarrier = ['web-e2e#e2e-ci--tests/a.spec.ts', 'web-e2e#e2e-ci-src--tests/a.spec.ts'];

      beforeEach(async (): Promise<void> => {
        await appendFile(join(workspace.directory, 'apps/web-e2e/tests/a.spec.ts'), '// edit\n');
        commitEdits(workspace);
      });

      it('WHEN TURBO_SCM_BASE is the commit before THEN its file task and carrier are returned', async (): Promise<void> => {
        vi.stubEnv('TURBO_SCM_BASE', 'HEAD~1');

        const tasks = await turboQueryAffectedTasks(workspace.directory, 'e2e-ci');

        expect(tasks.toSorted()).toStrictEqual(fileAndCarrier);
      });

      it('WHEN TURBO_SCM_HEAD is the commit before too THEN no affected task is returned', async (): Promise<void> => {
        vi.stubEnv('TURBO_SCM_BASE', 'HEAD~1');
        vi.stubEnv('TURBO_SCM_HEAD', 'HEAD~1');

        const tasks = await turboQueryAffectedTasks(workspace.directory, 'e2e-ci');

        expect(tasks).toStrictEqual([]);
      });

      it('WHEN TURBO_SCM_BASE is empty THEN turbo uses its default base, the branch itself, and returns nothing', async (): Promise<void> => {
        vi.stubEnv('TURBO_SCM_BASE', '');

        const tasks = await turboQueryAffectedTasks(workspace.directory, 'e2e-ci');

        expect(tasks).toStrictEqual([]);
      });

      it('WHEN TURBO_SCM_BASE names no commit THEN it throws with the ref, rather than returning no task', async (): Promise<void> => {
        vi.stubEnv('TURBO_SCM_BASE', 'no-such-ref');

        const query = turboQueryAffectedTasks(workspace.directory, 'e2e-ci');

        await expect(query).rejects.toThrow('no-such-ref');
      });
    });
  });
});
