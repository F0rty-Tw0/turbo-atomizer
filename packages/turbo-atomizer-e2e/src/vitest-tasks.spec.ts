import { beforeAll, describe, expect, it } from 'vitest';

import { ATOMS_TURBO_JSON, TEST_PACKAGE_DIR, VITEST_BASIC_SPECS } from './test/common/fixture-workspace.const.ts';
import type { FixtureCase, FixtureWorkspace } from './test/common/fixture-workspace.type.ts';
import { isPmSelected } from './test/utils/e2e-env.spec.util.ts';
import { createFixtureWorkspace } from './test/utils/fixture-workspace.spec.util.ts';
import { outputOf } from './test/utils/workspace-command.spec.util.ts';

const FIXTURE_CASES: FixtureCase[] = [
  { fixture: 'vitest-basic', pm: 'pnpm' },
  { fixture: 'vitest-basic-npm', pm: 'npm' }
];
const JOURNEYS = FIXTURE_CASES.filter(({ pm }): boolean => isPmSelected(pm));

describe('FEATURE: vitest file tasks', (): void => {
  describe.each(JOURNEYS)(
    'GIVEN the $fixture workspace on $pm, walked through one consumer journey in order',
    ({ fixture, pm }): void => {
      let workspace: FixtureWorkspace;

      beforeAll(async (): Promise<() => Promise<void>> => {
        workspace = await createFixtureWorkspace(fixture, pm);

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
    }
  );
});
