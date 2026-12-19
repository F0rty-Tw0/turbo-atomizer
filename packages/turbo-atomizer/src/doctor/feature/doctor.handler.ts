import type { RunnerEntries } from '../../shared/runner/common/runner.type.ts';
import { formatSyncError } from '../../sync/utils/sync-summary.util.ts';
import type { DoctorDeps } from '../common/doctor-facts.type.ts';
import { TURBO_DOCTOR_DEPS, doctorPackage } from '../domain-logic/doctor.ts';
import { formatDoctorReport, hasDoctorError } from '../utils/doctor-report.util.ts';

const doctorOne = async (packageDir: string, deps: DoctorDeps): Promise<number> => {
  try {
    const findings = await doctorPackage(packageDir, deps);
    const report = formatDoctorReport(packageDir, findings);

    process.stdout.write(report);

    return hasDoctorError(findings) ? 1 : 0;
  } catch (error) {
    const line = formatSyncError(packageDir, error);

    process.stderr.write(line);

    return 1;
  }
};

/** Spec §6.4: doctors each package in order; 1 when any package has an error finding or fails, else 0. */
export const doctorHandler = async (packageDirs: string[], entries: RunnerEntries): Promise<number> => {
  const deps: DoctorDeps = { ...TURBO_DOCTOR_DEPS, entries };
  let exitCode = 0;

  for (const packageDir of packageDirs) {
    const packageExitCode = await doctorOne(packageDir, deps);

    exitCode = Math.max(exitCode, packageExitCode);
  }

  return exitCode;
};
