import { describe, expect, it } from 'vitest';

import { defaultBranchWarning } from './default-branch-warning.util.ts';
import { SCM_BASE_ENV } from '../../shared/turbo/common/turbo.const.ts';
import { GITHUB_EVENT_ENV } from '../common/affected.const.ts';

const warningOn = (branch: string): string =>
  `on ${branch}, only uncommitted changes are compared. Set TURBO_SCM_BASE (for example HEAD~1) to compare with an earlier commit`;

describe('FEATURE: default branch warning', (): void => {
  describe('GIVEN no base in the environment', (): void => {
    it.each(['main', 'master'])('WHEN the branch is %s THEN the warning names it', (branch): void => {
      expect(defaultBranchWarning(branch, {})).toBe(warningOn(branch));
    });

    it.each(['feature/main', undefined])('WHEN the branch is %s THEN there is no warning', (branch): void => {
      expect(defaultBranchWarning(branch, {})).toBeUndefined();
    });
  });

  describe('GIVEN the main branch', (): void => {
    it('WHEN TURBO_SCM_BASE is empty THEN it warns, since turbo gets no base', (): void => {
      expect(defaultBranchWarning('main', { [SCM_BASE_ENV]: '' })).toBe(warningOn('main'));
    });

    it('WHEN TURBO_SCM_BASE is set THEN there is no warning', (): void => {
      expect(defaultBranchWarning('main', { [SCM_BASE_ENV]: 'HEAD~1' })).toBeUndefined();
    });

    it('WHEN a GitHub push started the run THEN there is no warning, since turbo compares with the commit before it', (): void => {
      expect(defaultBranchWarning('main', { [GITHUB_EVENT_ENV]: 'push' })).toBeUndefined();
    });

    it('WHEN another GitHub event started the run THEN it warns', (): void => {
      expect(defaultBranchWarning('main', { [GITHUB_EVENT_ENV]: 'workflow_dispatch' })).toBe(warningOn('main'));
    });
  });
});
