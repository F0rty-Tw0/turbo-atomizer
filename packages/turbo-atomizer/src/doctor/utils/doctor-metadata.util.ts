import type { AtomizerMetadata, WebServerFact } from '../../shared/atomizer/common/atomizer.type.ts';
import type { DoctorFinding } from '../common/doctor-finding.type.ts';
import { BUILT_IN_REPORTERS, HELPER_MISSING_FINDING } from '../common/doctor.const.ts';

const isUnshareable = (server: WebServerFact): boolean => server.url === undefined && server.port === undefined;

const isSet = (value: string | null): boolean => value !== null;

const unshareableFinding = (server: WebServerFact): DoctorFinding => {
  const message = `Web server "${server.command}" has neither url nor port, so it cannot be shared; every file run would start its own copy. Set url or port.`;
  const finding: DoctorFinding = { level: 'error', code: 'server-unshareable', message };

  return finding;
};

const customReporterFinding = (reporter: [string, unknown]): DoctorFinding => {
  const message = `Reporter "${reporter[0]}" is not built in; it gets no per-file output redirect, so it must not write to a fixed path.`;
  const finding: DoctorFinding = { level: 'warning', code: 'custom-reporter', message };

  return finding;
};

/** One error for each web server that has neither url nor port. */
export const serverFindings = (webServers: WebServerFact[]): DoctorFinding[] => {
  return webServers.filter(isUnshareable).map(unshareableFinding);
};

/** One warning for each reporter whose name is not in `builtIn`. */
export const reporterFindings = (reporters: AtomizerMetadata['reporters'], builtIn: string[]): DoctorFinding[] => {
  return reporters.filter(([name]): boolean => !builtIn.includes(name)).map(customReporterFinding);
};

const setupFindings = (setupProjects: string[]): DoctorFinding[] => {
  if (setupProjects.length === 0) return [];

  const names = setupProjects.join(', ');
  const message = `Setup projects (${names}) run once per spec file, not once per suite.`;
  const finding: DoctorFinding = { level: 'warning', code: 'setup-projects', message };

  return [finding];
};

const snapshotFindings = (metadata: AtomizerMetadata): DoctorFinding[] => {
  const hasSnapshotDir = metadata.snapshotDirs.some(isSet);
  const hasPathTemplate = metadata.snapshotPathTemplates.some(isSet);

  if (!hasSnapshotDir && !hasPathTemplate) return [];

  const message =
    'A custom snapshotDir or snapshotPathTemplate is set; snapshots outside the default `<spec>-snapshots/` folders are an input shared by every file task.';
  const finding: DoctorFinding = { level: 'warning', code: 'custom-snapshot-path', message };

  return [finding];
};

/** Checks the `withAtomizer` metadata: unshareable web servers, setup projects, custom snapshot paths and custom reporters. */
const checkMetadata = (metadata: AtomizerMetadata): DoctorFinding[] => {
  const webServerFindings = serverFindings(metadata.webServers);
  const setupProjectFindings = setupFindings(metadata.setupProjects);
  const snapshotPathFindings = snapshotFindings(metadata);
  const customReporterFindings = reporterFindings(metadata.reporters, BUILT_IN_REPORTERS);

  return [...webServerFindings, ...setupProjectFindings, ...snapshotPathFindings, ...customReporterFindings];
};

/** `checkMetadata`, or the missing-helper error when the config reports no metadata. */
export const checkPlaywrightMetadata = (metadata: AtomizerMetadata | undefined): DoctorFinding[] => {
  if (metadata === undefined) return [HELPER_MISSING_FINDING];

  return checkMetadata(metadata);
};
