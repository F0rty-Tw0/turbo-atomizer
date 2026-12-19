import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockInstance } from 'vitest';

import { affectedPackage } from './affected.ts';
import { fixtureDirectory } from '../../test/utils/fixture-copy.spec.util.ts';
import type { AffectedDeps } from '../common/affected.type.ts';

type AffectedProbe = {
  readonly deps: AffectedDeps;
  readonly calls: unknown[][];
};

const ROOT = fixtureDirectory('basic');
const PACKAGE_DIR = join(ROOT, 'apps/e2e');

const branchWarning = (branch: string): string => {
  const problem = `on ${branch}, only uncommitted changes are compared`;

  return `turbo-atomizer affected: warning: ${problem}. Set TURBO_SCM_BASE (for example HEAD~1) to compare with an earlier commit\n`;
};

const affectedProbe = (fullNames: string[], turboCode: number, branch?: string, hasMain = false): AffectedProbe => {
  const calls: unknown[][] = [];

  const queryAffectedTasks = async (root: string, task: string): Promise<string[]> => {
    calls.push(['query', root, task]);

    return Promise.resolve(fullNames);
  };

  const runTurbo = async (root: string, args: string[]): Promise<number> => {
    calls.push(['run', root, args]);

    return Promise.resolve(turboCode);
  };

  const currentBranch = async (): Promise<string | undefined> => Promise.resolve(branch);
  const hasGitRef = async (_root: string, name: string): Promise<boolean> => Promise.resolve(hasMain && name === 'main');
  const deps: AffectedDeps = { currentBranch, hasGitRef, queryAffectedTasks, runTurbo };
  const probe: AffectedProbe = { deps, calls };

  return probe;
};

describe('FEATURE: affected package', (): void => {
  let stdoutSpy: MockInstance<typeof process.stdout.write>;
  let stderrSpy: MockInstance<typeof process.stderr.write>;

  beforeEach((): void => {
    stdoutSpy = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    stderrSpy = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    vi.stubEnv('TURBO_SCM_BASE', undefined);
    vi.stubEnv('GITHUB_EVENT_NAME', undefined);
  });

  afterEach((): void => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  describe('GIVEN no affected file task in the test package', (): void => {
    it('WHEN run THEN it prints a notice, skips turbo run and exits 0', async (): Promise<void> => {
      const probe = affectedProbe(['e2e-atoms#e2e-ci--tests/a.spec.ts'], 0);
      const queryCall = ['query', ROOT, 'e2e-ci'];

      const code = await affectedPackage(PACKAGE_DIR, [], probe.deps);

      expect(code).toBe(0);
      expect(probe.calls).toStrictEqual([queryCall]);
      expect(stdoutSpy).toHaveBeenCalledWith('no affected file tasks in e2e\n');
    });

    it('WHEN run on main without a base THEN it warns and still exits 0', async (): Promise<void> => {
      const probe = affectedProbe([], 0, 'main');

      const code = await affectedPackage(PACKAGE_DIR, [], probe.deps);

      expect(code).toBe(0);
      expect(stderrSpy).toHaveBeenCalledExactlyOnceWith(branchWarning('main'));
    });

    it('WHEN run on master without a main THEN it warns, since turbo compares master with itself', async (): Promise<void> => {
      const probe = affectedProbe([], 0, 'master');

      await affectedPackage(PACKAGE_DIR, [], probe.deps);

      expect(stderrSpy).toHaveBeenCalledExactlyOnceWith(branchWarning('master'));
    });

    it('WHEN run on master while a main exists THEN it does not warn, since turbo compares with main', async (): Promise<void> => {
      const probe = affectedProbe([], 0, 'master', true);

      await affectedPackage(PACKAGE_DIR, [], probe.deps);

      expect(stderrSpy).not.toHaveBeenCalled();
    });

    it('WHEN run on main with TURBO_SCM_BASE THEN it does not warn', async (): Promise<void> => {
      vi.stubEnv('TURBO_SCM_BASE', 'HEAD~1');

      const probe = affectedProbe([], 0, 'main');

      await affectedPackage(PACKAGE_DIR, [], probe.deps);

      expect(stderrSpy).not.toHaveBeenCalled();
    });
  });

  describe('GIVEN affected file tasks in the test package and its generated copy', (): void => {
    const fullNames = ['e2e#e2e-ci--tests/b.spec.ts', 'e2e-atoms#e2e-ci--tests/b.spec.ts', 'e2e#e2e-ci--tests/a.spec.ts'];

    it('WHEN run THEN turbo runs only the own tasks from the workspace root with the forwarded args', async (): Promise<void> => {
      const probe = affectedProbe(fullNames, 0);
      const args = [
        'e2e-ci--tests/a.spec.ts',
        'e2e-ci--tests/b.spec.ts',
        '--filter=e2e',
        '--continue=dependencies-successful',
        '--concurrency=2'
      ];
      const runCall = ['run', ROOT, args];

      const code = await affectedPackage(PACKAGE_DIR, ['--concurrency=2'], probe.deps);

      expect(code).toBe(0);
      expect(probe.calls[1]).toStrictEqual(runCall);
    });

    it('WHEN run on main without a base THEN it does not warn', async (): Promise<void> => {
      const probe = affectedProbe(fullNames, 0, 'main');

      await affectedPackage(PACKAGE_DIR, [], probe.deps);

      expect(stderrSpy).not.toHaveBeenCalled();
    });

    it('WHEN turbo exits non-zero THEN that code is returned', async (): Promise<void> => {
      const probe = affectedProbe(fullNames, 3);

      const code = await affectedPackage(PACKAGE_DIR, [], probe.deps);

      expect(code).toBe(3);
    });
  });

  describe('GIVEN a test package whose package.json has no name', (): void => {
    let directory: string;

    beforeEach(async (): Promise<void> => {
      directory = await mkdtemp(join(tmpdir(), 'atomizer-affected-'));
      await writeFile(join(directory, 'package.json'), '{ "private": true }\n');
    });

    afterEach(async (): Promise<void> => {
      await rm(directory, { force: true, recursive: true });
    });

    it('WHEN run THEN it reports the missing name, queries nothing and exits 1', async (): Promise<void> => {
      const probe = affectedProbe([], 0);

      const code = await affectedPackage(directory, [], probe.deps);

      expect(code).toBe(1);
      expect(probe.calls).toStrictEqual([]);
      expect(stderrSpy).toHaveBeenCalledWith(`turbo-atomizer affected: ${join(directory, 'package.json')} has no name\n`);
    });
  });
});
