import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { ReleaseScenario } from './test/common/release-scenario.type.ts';
import { createReleaseScenario } from './test/utils/release-scenario.spec.util.ts';

describe('FEATURE: release driver', (): void => {
  describe('GIVEN an unreleased turbo-atomizer at 0.0.0 and no release tags', (): void => {
    let scenario: ReleaseScenario;

    beforeEach((): void => {
      scenario = createReleaseScenario();
    });

    afterEach((): void => {
      scenario.dispose();
    });

    describe('WHEN a minor release is planned', (): void => {
      it('THEN it reports turbo-atomizer and next version 0.1.0', (): void => {
        const result = scenario.run('plan', 'minor');

        expect(result.status, result.stderr).toBe(0);
        expect(result.stdout).toContain('Project: turbo-atomizer');
        expect(result.stdout).toContain('Next version: 0.1.0');
      });

      it('THEN the manifest version is unchanged', (): void => {
        scenario.run('plan', 'minor');

        const version = scenario.version();

        expect(version).toBe('0.0.0');
      });
    });

    describe('WHEN a minor release is prepared', (): void => {
      beforeEach((): void => {
        const result = scenario.run('prepare', 'minor');

        expect(result.status, result.stderr).toBe(0);
      });

      it('THEN the CHANGELOG ships the curated 0.1.0 entry under a dated heading', (): void => {
        const changelog = scenario.changelog();

        expect(changelog).toMatch(/^## 0\.1\.0 \(\d{4}-\d{2}-\d{2}\)\n\nFirst release\.\n/m);
      });

      it('THEN no commit subject is written into the CHANGELOG', (): void => {
        const changelog = scenario.changelog();

        expect(changelog).not.toContain('ship the scenario feature');
      });

      it('THEN the manifest version is 0.1.0', (): void => {
        const version = scenario.version();

        expect(version).toBe('0.1.0');
      });

      it('THEN the release is tagged v0.1.0', (): void => {
        const tags = scenario.tags();

        expect(tags).toEqual(['v0.1.0']);
      });

      it('THEN the version is written to GITHUB_OUTPUT for the push step', (): void => {
        const output = scenario.githubOutput();

        expect(output).toBe('version=0.1.0\n');
      });
    });

    describe('WHEN a patch release is prepared', (): void => {
      it('THEN it fails because 0.0.1 has no curated entry', (): void => {
        const result = scenario.run('prepare', 'patch');

        expect(result.status).not.toBe(0);
        expect(result.stderr).toContain('"## 0.0.1 (unreleased)"');
      });

      it('THEN no release tag is created', (): void => {
        scenario.run('prepare', 'patch');

        const tags = scenario.tags();

        expect(tags).toEqual([]);
      });
    });

    it('WHEN a patch release is planned THEN it fails because 0.0.1 has no curated entry', (): void => {
      const result = scenario.run('plan', 'patch');

      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain('"## 0.0.1 (unreleased)"');
    });

    it('WHEN the bump is not patch, minor or major THEN it fails with usage', (): void => {
      const result = scenario.run('plan', 'huge');

      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain('Expected patch, minor, or major.');
    });
  });

  describe('GIVEN turbo-atomizer released as v0.1.0 and a feat committed since', (): void => {
    let scenario: ReleaseScenario;

    beforeEach((): void => {
      scenario = createReleaseScenario();

      const result = scenario.run('prepare', 'minor');

      expect(result.status, result.stderr).toBe(0);

      scenario.commit('feat: add a second scenario feature');
    });

    afterEach((): void => {
      scenario.dispose();
    });

    describe('WHEN a patch release is prepared', (): void => {
      beforeEach((): void => {
        const result = scenario.run('prepare', 'patch');

        expect(result.status, result.stderr).toBe(0);
      });

      it('THEN it prepends a 0.1.1 entry generated from the commit since v0.1.0', (): void => {
        const changelog = scenario.changelog();

        expect(changelog).toMatch(/^## 0\.1\.1 \(\d{4}-\d{2}-\d{2}\)\n\n### 🚀 Features\n\n- add a second scenario feature\n/);
      });

      it('THEN the curated 0.1.0 entry is kept below it', (): void => {
        const changelog = scenario.changelog();

        expect(changelog).toMatch(/^## 0\.1\.0 \(\d{4}-\d{2}-\d{2}\)\n\nFirst release\.\n/m);
      });

      it('THEN the release is tagged v0.1.1', (): void => {
        const tags = scenario.tags();

        expect(tags).toEqual(['v0.1.0', 'v0.1.1']);
      });

      it('THEN the version is written to GITHUB_OUTPUT for the push step', (): void => {
        const output = scenario.githubOutput();

        expect(output).toBe('version=0.1.0\nversion=0.1.1\n');
      });
    });
  });

  describe('GIVEN turbo-atomizer released as v0.1.0', (): void => {
    let scenario: ReleaseScenario;

    beforeEach((): void => {
      scenario = createReleaseScenario();

      const result = scenario.run('prepare', 'minor');

      expect(result.status, result.stderr).toBe(0);
    });

    afterEach((): void => {
      scenario.dispose();
    });

    it('WHEN a commit whose body has a BREAKING CHANGE: footer is released as a patch THEN the entry lists it under breaking changes', (): void => {
      scenario.commit('refactor: move the config loader', undefined, 'BREAKING CHANGE: the config path moved');

      const result = scenario.run('prepare', 'patch');
      const changelog = scenario.changelog();

      expect(result.status, result.stderr).toBe(0);
      expect(changelog).toMatch(/^## 0\.1\.1 \(\d{4}-\d{2}-\d{2}\)\n\n### ⚠️ Breaking Changes\n\n- move the config loader\n/);
    });

    it('WHEN two fixes with bodies are released as a patch THEN the entry lists both, newest first', (): void => {
      scenario.commit('fix: read the config once', undefined, 'The loader cached nothing.');
      scenario.commit('fix: keep the exit code', undefined, 'A failed server returned 0.');

      const result = scenario.run('prepare', 'patch');
      const changelog = scenario.changelog();

      expect(result.status, result.stderr).toBe(0);
      expect(changelog).toMatch(/^## 0\.1\.1 \(\d{4}-\d{2}-\d{2}\)\n\n### 🩹 Fixes\n\n- keep the exit code\n- read the config once\n/);
    });

    it('WHEN only a commit outside the package is released as a patch THEN the entry is a version bump only', (): void => {
      scenario.commit('feat: outside change', 'outside.js');

      const result = scenario.run('prepare', 'patch');
      const changelog = scenario.changelog();

      expect(result.status, result.stderr).toBe(0);
      expect(changelog).not.toContain('outside change');
      expect(changelog).toContain('This was a version bump only, there were no code changes.');
    });
  });
});
