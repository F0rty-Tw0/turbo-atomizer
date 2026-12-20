import type { AtomizerMetadata } from '../../shared/atomizer/common/atomizer.type.ts';
import type { DoctorFinding } from '../common/doctor-finding.type.ts';
import { VITEST_BUILT_IN_REPORTERS } from '../common/doctor.const.ts';
import { reporterFindings, serverFindings } from './doctor-metadata.util.ts';

const snapshotFindings = (metadata: AtomizerMetadata): DoctorFinding[] => {
  const hasOwnPaths = metadata.snapshotPathTemplates.some((template): boolean => template !== null);

  if (!hasOwnPaths) return [];

  const message =
    'resolveSnapshotPath is set; snapshots can be outside the default __snapshots__ folders, so they are an input shared by every file task.';
  const finding: DoctorFinding = { level: 'warning', code: 'custom-snapshot-path', message };

  return [finding];
};

const coverageFindings = (metadata: AtomizerMetadata): DoctorFinding[] => {
  if (metadata.coverageEnabled !== true) return [];

  const message =
    'Coverage is on in the vitest config, but file tasks and merge-reports turn it off; run vitest directly for coverage.';
  const finding: DoctorFinding = { level: 'warning', code: 'coverage-disabled', message };

  return [finding];
};

/** Checks the facts of a vitest config. A vitest package needs no helper, so a config without metadata is fine. */
export const checkVitestMetadata = (metadata: AtomizerMetadata | undefined): DoctorFinding[] => {
  if (metadata === undefined) return [];

  const webServerFindings = serverFindings(metadata.webServers);
  const snapshotPathFindings = snapshotFindings(metadata);
  const customReporterFindings = reporterFindings(metadata.reporters, VITEST_BUILT_IN_REPORTERS);
  const coverageWarnings = coverageFindings(metadata);

  return [...webServerFindings, ...snapshotPathFindings, ...customReporterFindings, ...coverageWarnings];
};
