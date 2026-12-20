import { describe, expect, it } from 'vitest';
import { ReportersMap } from 'vitest/node';

import type { AtomizerMetadata } from '../../shared/atomizer/common/atomizer.type.ts';
import type { DoctorFinding } from '../common/doctor-finding.type.ts';
import { VITEST_BUILT_IN_REPORTERS } from '../common/doctor.const.ts';
import { DOCTOR_METADATA_STUB, WEB_SERVER_STUB } from '../test/stubs/doctor-facts.stub.ts';
import { checkVitestMetadata } from './vitest-metadata.util.ts';

const findingsOf = (metadata: Partial<AtomizerMetadata>): DoctorFinding[] => {
  return checkVitestMetadata({ ...DOCTOR_METADATA_STUB, ...metadata });
};

describe('FEATURE: doctor vitest metadata checks', (): void => {
  describe('GIVEN a config with nothing to report', (): void => {
    it('WHEN there is no metadata THEN there are no findings', (): void => {
      expect(checkVitestMetadata(undefined)).toStrictEqual([]);
    });

    const quietCases: Partial<AtomizerMetadata>[] = [
      {},
      { setupProjects: ['setup'] },
      { snapshotDirs: [null], snapshotPathTemplates: [null] },
      { webServers: [WEB_SERVER_STUB] },
      { coverageEnabled: false }
    ];

    it.each(quietCases)('WHEN the metadata has %j THEN there are no findings', (metadata): void => {
      expect(findingsOf(metadata)).toStrictEqual([]);
    });
  });

  describe('GIVEN a config that sets resolveSnapshotPath', (): void => {
    it('WHEN it is checked THEN a custom-snapshot-path warning names the option', (): void => {
      const message =
        'resolveSnapshotPath is set; snapshots can be outside the default __snapshots__ folders, so they are an input shared by every file task.';

      const findings = findingsOf({ snapshotPathTemplates: ['resolveSnapshotPath'] });

      expect(findings).toStrictEqual([{ level: 'warning', code: 'custom-snapshot-path', message }]);
    });
  });

  describe('GIVEN configured reporters', (): void => {
    it('WHEN one is a reporter instance THEN only that one gets a custom-reporter warning', (): void => {
      const reporters: [string, unknown][] = [
        ['html', {}],
        ['tree', {}],
        ['SlowReporter', {}]
      ];

      const findings = findingsOf({ reporters });

      expect(findings).toMatchObject([{ level: 'warning', code: 'custom-reporter' }]);
      expect(findings[0]?.message).toContain('SlowReporter');
    });

    it('WHEN the built-in list is compared with the installed vitest THEN it has the same names and html', (): void => {
      // 'html' is a package of its own, which vitest accepts by name.
      const mapNames = Object.keys(ReportersMap);
      const names = [...mapNames, 'html'];

      expect(VITEST_BUILT_IN_REPORTERS.toSorted()).toStrictEqual(names.toSorted());
    });
  });

  describe('GIVEN a web server without url and port', (): void => {
    it('WHEN it is checked THEN a server-unshareable error is returned', (): void => {
      const webServers = [{ command: 'serve' }];

      const findings = findingsOf({ webServers });

      expect(findings).toMatchObject([{ level: 'error', code: 'server-unshareable' }]);
    });
  });

  describe('GIVEN a config with coverage on', (): void => {
    it('WHEN it is checked THEN a coverage-disabled warning says how to get coverage', (): void => {
      const message =
        'Coverage is on in the vitest config, but file tasks and merge-reports turn it off; run vitest directly for coverage.';

      const findings = findingsOf({ coverageEnabled: true });

      expect(findings).toStrictEqual([{ level: 'warning', code: 'coverage-disabled', message }]);
    });
  });
});
