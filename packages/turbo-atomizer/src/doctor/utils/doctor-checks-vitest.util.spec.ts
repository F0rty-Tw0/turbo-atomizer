import { describe, expect, it } from 'vitest';

import { runDoctorChecks } from './doctor-checks.util.ts';
import type { AtomizerMetadata } from '../../shared/atomizer/common/atomizer.type.ts';
import { VITEST_RUNNER_STUB } from '../../shared/runner/test/stubs/runner.stub.ts';
import type { DoctorFacts } from '../common/doctor-facts.type.ts';
import type { DoctorFinding } from '../common/doctor-finding.type.ts';
import { DOCTOR_FACTS_STUB, DOCTOR_METADATA_STUB, WEB_SERVER_STUB } from '../test/stubs/doctor-facts.stub.ts';

const versions = { runner: '5.1.2', turbo: '2.11.17' };

const serverMetadata: AtomizerMetadata = { ...DOCTOR_METADATA_STUB, webServers: [WEB_SERVER_STUB] };

const findingsOf = (facts: Partial<DoctorFacts>): DoctorFinding[] => {
  return runDoctorChecks({ ...DOCTOR_FACTS_STUB, runnerName: 'vitest', versions, ...facts }, VITEST_RUNNER_STUB);
};

describe('FEATURE: doctor checks of a vitest package', (): void => {
  describe('GIVEN a healthy package', (): void => {
    it('WHEN the checks run THEN there are no findings', (): void => {
      expect(findingsOf({})).toStrictEqual([]);
    });

    it('WHEN the config reports no metadata THEN no helper is asked for', (): void => {
      expect(findingsOf({ metadata: undefined })).toStrictEqual([]);
    });
  });

  describe('GIVEN a config with coverage on', (): void => {
    it('WHEN the checks run THEN the vitest metadata checks are used', (): void => {
      const metadata: AtomizerMetadata = { ...DOCTOR_METADATA_STUB, coverageEnabled: true };

      const findings = findingsOf({ metadata });

      expect(findings).toMatchObject([{ level: 'warning', code: 'coverage-disabled' }]);
    });
  });

  describe('GIVEN installed peer versions', (): void => {
    it('WHEN vitest is below the minimum THEN a peer-version error is returned', (): void => {
      const installed = { ...versions, runner: '5.1.1' };

      const findings = findingsOf({ versions: installed });

      expect(findings).toMatchObject([{ level: 'error', code: 'peer-version' }]);
    });

    it('WHEN vitest is above the tested range THEN a vitest-untested warning is returned', (): void => {
      const installed = { ...versions, runner: '6.0.0' };

      const findings = findingsOf({ versions: installed });

      expect(findings).toMatchObject([{ level: 'warning', code: 'vitest-untested' }]);
    });

    it('WHEN turbo is above the tested range THEN a turbo-untested warning is returned', (): void => {
      const installed = { ...versions, turbo: '2.12.0' };

      const findings = findingsOf({ versions: installed });

      expect(findings).toMatchObject([{ level: 'warning', code: 'turbo-untested' }]);
    });
  });

  describe('GIVEN dependsOn names another package task', (): void => {
    it('WHEN the config has a web server THEN an app-dependency-missing error is returned', (): void => {
      const findings = findingsOf({ dependsOn: ['api#build'], metadata: serverMetadata });

      expect(findings).toMatchObject([{ level: 'error', code: 'app-dependency-missing' }]);
    });

    it('WHEN the config has no web server THEN there are no findings', (): void => {
      const findings = findingsOf({ dependsOn: ['api#build'] });

      expect(findings).toStrictEqual([]);
    });
  });
});
