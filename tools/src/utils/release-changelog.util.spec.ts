import { describe, expect, it } from 'vitest';

import type { ReleaseCommit } from '../common/release.type.ts';
import { parseCommit, renderChangelogSection } from './release-changelog.util.ts';

const BUMP_ONLY_SECTION = '## 0.0.2 (2026-12-20)\n\nThis was a version bump only, there were no code changes.\n';

describe('FEATURE: release changelog', (): void => {
  describe('GIVEN a conventional commit subject', (): void => {
    it('WHEN a scoped fix is parsed THEN type, scope and description are split out', (): void => {
      const expected: ReleaseCommit = { breaking: false, description: 'handle empty input', scope: 'cli', type: 'fix' };

      const commit = parseCommit('fix(cli): handle empty input', '');

      expect(commit).toStrictEqual(expected);
    });

    it('WHEN an unscoped subject with ! is parsed THEN it is breaking with a null scope', (): void => {
      const expected: ReleaseCommit = { breaking: true, description: 'drop the old flag', scope: null, type: 'feat' };

      const commit = parseCommit('feat!: drop the old flag', '');

      expect(commit).toStrictEqual(expected);
    });

    it('WHEN the body has a BREAKING CHANGE: line THEN it is breaking', (): void => {
      const expected: ReleaseCommit = { breaking: true, description: 'move files', scope: null, type: 'refactor' };

      const commit = parseCommit('refactor: move files', 'BREAKING CHANGE: paths moved');

      expect(commit).toStrictEqual(expected);
    });

    it('WHEN the body has a BREAKING-CHANGE: footer THEN it is breaking', (): void => {
      const expected: ReleaseCommit = { breaking: true, description: 'move files', scope: null, type: 'refactor' };

      const commit = parseCommit('refactor: move files', 'Moves the files.\n\nBREAKING-CHANGE: paths moved');

      expect(commit).toStrictEqual(expected);
    });
  });

  describe('GIVEN a non-conventional subject', (): void => {
    it('WHEN it is parsed THEN it is null', (): void => {
      const commit = parseCommit('Merge pull request #14 from x/y', '');

      expect(commit).toBeNull();
    });
  });

  describe('GIVEN breaking, fix and docs commits', (): void => {
    it('WHEN the section is rendered THEN breaking commits head the section and docs are left out', (): void => {
      const commits: ReleaseCommit[] = [
        { breaking: true, description: 'drop the old flag', scope: 'cli', type: 'feat' },
        { breaking: false, description: 'pin node', scope: null, type: 'fix' },
        { breaking: true, description: 'move files', scope: null, type: 'refactor' },
        { breaking: false, description: 'tidy docs', scope: null, type: 'docs' }
      ];

      const section = renderChangelogSection('0.2.0', '2026-12-20', commits);

      expect(section).toBe(
        '## 0.2.0 (2026-12-20)\n\n### ⚠️ Breaking Changes\n\n- **cli:** drop the old flag\n- move files\n\n### 🚀 Features\n\n- **cli:** drop the old flag\n\n### 🩹 Fixes\n\n- pin node\n'
      );
    });
  });

  describe('GIVEN a perf commit', (): void => {
    it('WHEN the section is rendered THEN it is listed under Performance', (): void => {
      const commits: ReleaseCommit[] = [{ breaking: false, description: 'cache reads', scope: 'io', type: 'perf' }];

      const section = renderChangelogSection('0.0.2', '2026-12-20', commits);

      expect(section).toBe('## 0.0.2 (2026-12-20)\n\n### 🔥 Performance\n\n- **io:** cache reads\n');
    });
  });

  describe('GIVEN no commits', (): void => {
    it('WHEN the section is rendered THEN the body is the bump-only line', (): void => {
      const section = renderChangelogSection('0.0.2', '2026-12-20', []);

      expect(section).toBe(BUMP_ONLY_SECTION);
    });
  });

  describe('GIVEN only a docs commit', (): void => {
    it('WHEN the section is rendered THEN the body is the bump-only line', (): void => {
      const commits: ReleaseCommit[] = [{ breaking: false, description: 'tidy docs', scope: null, type: 'docs' }];

      const section = renderChangelogSection('0.0.2', '2026-12-20', commits);

      expect(section).toBe(BUMP_ONLY_SECTION);
    });
  });
});
