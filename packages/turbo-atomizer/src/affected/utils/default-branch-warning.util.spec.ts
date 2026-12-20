import { describe, expect, it } from 'vitest';

import { SCM_BASE_ENV } from '../../shared/turbo/common/turbo.const.ts';
import { GITHUB_EVENT_ENV } from '../common/affected.const.ts';
import { defaultBranchWarning } from './default-branch-warning.util.ts';

const warningOn = (branch: string): string =>
  `on ${branch}, only uncommitted changes are compared. Set TURBO_SCM_BASE (for example HEAD~1) to compare with an earlier commit`;

describe('FEATURE: default branch warning', (): void => {
  describe('GIVEN no base in the environment and no main ref', (): void => {
    it.each(['main', 'master'])('WHEN the branch is %s THEN the warning names it', (branch): void => {
      expect(defaultBranchWarning(branch, false, {})).toBe(warningOn(branch));
    });

    it.each(['feature/main', undefined])('WHEN the branch is %s THEN there is no warning', (branch): void => {
      expect(defaultBranchWarning(branch, false, {})).toBeUndefined();
    });
  });

  describe('GIVEN the master branch in a repository that also has a main', (): void => {
    it('WHEN there is no base THEN there is no warning, since turbo compares with main', (): void => {
      expect(defaultBranchWarning('master', true, {})).toBeUndefined();
    });
  });

  describe('GIVEN the main branch', (): void => {
    it('WHEN there is no base THEN it warns, since turbo compares main with itself', (): void => {
      expect(defaultBranchWarning('main', true, {})).toBe(warningOn('main'));
    });

    it('WHEN TURBO_SCM_BASE is empty THEN it warns, since turbo gets no base', (): void => {
      expect(defaultBranchWarning('main', true, { [SCM_BASE_ENV]: '' })).toBe(warningOn('main'));
    });

    it('WHEN TURBO_SCM_BASE is set THEN there is no warning', (): void => {
      expect(defaultBranchWarning('main', true, { [SCM_BASE_ENV]: 'HEAD~1' })).toBeUndefined();
    });

    it('WHEN a GitHub push started the run THEN there is no warning, since turbo compares with the commit before it', (): void => {
      expect(defaultBranchWarning('main', true, { [GITHUB_EVENT_ENV]: 'push' })).toBeUndefined();
    });

    it('WHEN another GitHub event started the run THEN it warns', (): void => {
      expect(defaultBranchWarning('main', true, { [GITHUB_EVENT_ENV]: 'workflow_dispatch' })).toBe(warningOn('main'));
    });
  });
});
