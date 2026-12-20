import { describe, expect, it } from 'vitest';

import { PLAYWRIGHT_RUNNER_STUB } from '../../runner/test/stubs/runner.stub.ts';
import type { PeerVersionFinding } from '../common/workspace.type.ts';
import { checkPeerVersions, checkVitestVersion } from './peer-versions.util.ts';

describe('FEATURE: peer versions', (): void => {
  describe('GIVEN versions inside the peer ranges', (): void => {
    it('WHEN turbo 2.11.17 and Playwright 1.66.1 are checked THEN there are no findings', (): void => {
      const findings = checkPeerVersions('2.11.17', '1.66.1', PLAYWRIGHT_RUNNER_STUB);

      expect(findings).toStrictEqual([]);
    });

    it('WHEN Playwright is exactly the minimum 1.66.1 THEN there are no findings', (): void => {
      const findings = checkPeerVersions('2.11.17', '1.66.1', PLAYWRIGHT_RUNNER_STUB);

      expect(findings).toStrictEqual([]);
    });
  });

  describe('GIVEN turbo above the tested range', (): void => {
    it('WHEN turbo 2.12.0 is checked THEN one turbo warning is returned', (): void => {
      const findings = checkPeerVersions('2.12.0', '1.66.1', PLAYWRIGHT_RUNNER_STUB);

      expect(findings).toMatchObject([{ level: 'warning', peer: 'turbo', version: '2.12.0' }]);
    });

    it('WHEN turbo is a 2.12 prerelease THEN one turbo warning is returned', (): void => {
      const findings = checkPeerVersions('2.12.0-canary.3', '1.66.1', PLAYWRIGHT_RUNNER_STUB);

      expect(findings).toMatchObject([{ level: 'warning', peer: 'turbo' }]);
    });

    it('WHEN turbo is 3.0.0 THEN the warning message names the tested range', (): void => {
      const [finding] = checkPeerVersions('3.0.0', '1.66.1', PLAYWRIGHT_RUNNER_STUB);

      expect(finding?.message).toContain('>=2.11.17 <2.12.0');
    });
  });

  describe('GIVEN versions below the minimum', (): void => {
    it('WHEN Playwright 1.55.0 is checked THEN one Playwright error is returned', (): void => {
      const findings = checkPeerVersions('2.11.17', '1.55.0', PLAYWRIGHT_RUNNER_STUB);

      expect(findings).toMatchObject([{ level: 'error', peer: '@playwright/test', version: '1.55.0' }]);
    });

    it('WHEN turbo 2.11.16 is checked THEN one turbo error is returned', (): void => {
      const findings = checkPeerVersions('2.11.16', '1.66.1', PLAYWRIGHT_RUNNER_STUB);

      expect(findings).toMatchObject([{ level: 'error', peer: 'turbo' }]);
    });

    it('WHEN turbo 2.9.10 is checked THEN numeric order is used, not text order', (): void => {
      const findings = checkPeerVersions('2.9.10', '1.66.1', PLAYWRIGHT_RUNNER_STUB);

      expect(findings).toMatchObject([{ level: 'error', peer: 'turbo' }]);
    });
  });

  describe('GIVEN a runner with its own version check', (): void => {
    it('WHEN its version is checked THEN the findings of that check are returned', (): void => {
      const finding: PeerVersionFinding = { level: 'error', peer: '@playwright/test', version: '9.9.9', message: 'from the runner' };
      const checkVersion = (): PeerVersionFinding[] => [finding];

      const findings = checkPeerVersions('2.11.17', '9.9.9', { checkVersion });

      expect(findings).toStrictEqual([finding]);
    });
  });

  describe('GIVEN a vitest version', (): void => {
    it.each(['5.1.2', '5.9.0'])('WHEN %s is checked THEN there are no findings', (version): void => {
      const findings = checkVitestVersion(version);

      expect(findings).toStrictEqual([]);
    });

    it('WHEN 5.1.1 is checked THEN the error names the minimum', (): void => {
      const findings = checkVitestVersion('5.1.1');

      expect(findings).toStrictEqual([
        { level: 'error', peer: 'vitest', version: '5.1.1', message: 'vitest 5.1.1 is below the minimum 5.1.2; upgrade vitest.' }
      ]);
    });

    it('WHEN 6.0.0 is checked THEN the warning names the tested range', (): void => {
      const message = 'vitest 6.0.0 is outside the tested range >=5.1.2 <6.0.0; turbo-atomizer may not work with it.';

      const findings = checkVitestVersion('6.0.0');

      expect(findings).toStrictEqual([{ level: 'warning', peer: 'vitest', version: '6.0.0', message }]);
    });

    it('WHEN a 6.0.0 prerelease is checked THEN one vitest warning is returned', (): void => {
      const findings = checkVitestVersion('6.0.0-beta.1');

      expect(findings).toMatchObject([{ level: 'warning', peer: 'vitest' }]);
    });

    it('WHEN it is not semver THEN one vitest error is returned', (): void => {
      const findings = checkVitestVersion('next');

      expect(findings).toMatchObject([{ level: 'error', peer: 'vitest' }]);
    });
  });

  describe('GIVEN a version that is not semver', (): void => {
    it('WHEN it is checked THEN an error naming the version is returned', (): void => {
      const findings = checkPeerVersions('latest', '1.66.1', PLAYWRIGHT_RUNNER_STUB);

      expect(findings).toMatchObject([{ level: 'error', peer: 'turbo', version: 'latest' }]);
    });
  });
});
