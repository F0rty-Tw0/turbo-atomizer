import { resolve } from 'node:path';

import { loadAtomizerConfig } from '../../shared/config/domain-logic/atomizer-config.ts';
import { RunnerListException } from '../../shared/runner/common/runner-list.exception.ts';
import { getRunner } from '../../shared/runner/domain-logic/runner-registry.ts';
import { turboQueryFileDeps, turboQueryPackageTasks } from '../../shared/turbo/data-access/turbo-query.process.ts';
import type { DoctorDeps } from '../common/doctor-facts.type.ts';
import type { DoctorFinding } from '../common/doctor-finding.type.ts';
import { runDoctorChecks, toVersionFinding } from '../utils/doctor-checks.util.ts';
import { gatherDoctorFacts } from './doctor-facts.ts';

export const TURBO_DOCTOR_DEPS: Omit<DoctorDeps, 'entries'> = {
  queryFileDeps: turboQueryFileDeps,
  queryPackageTasks: turboQueryPackageTasks
};

const checkPackage = async (packageDir: string, deps: DoctorDeps): Promise<DoctorFinding[]> => {
  const facts = await gatherDoctorFacts(packageDir, deps);
  const runner = getRunner(facts.runnerName, deps.entries);

  return runDoctorChecks(facts, runner);
};

const unsupportedRunnerFindings = async (packageDir: string, deps: DoctorDeps): Promise<DoctorFinding[]> => {
  const { config } = await loadAtomizerConfig(packageDir);
  const runner = getRunner(config.runner, deps.entries);
  const version = runner.version(packageDir);
  const findings = runner.checkVersion(version).map(toVersionFinding);

  return findings.filter((finding): boolean => finding.level === 'error');
};

/**
 * Spec §6.4: every finding for one test package; any `error` finding fails doctor.
 * A test tool below the minimum can fail while its config is listed. Its version is the finding then, not that failure.
 */
export const doctorPackage = async (packageDir: string, deps: DoctorDeps): Promise<DoctorFinding[]> => {
  try {
    return await checkPackage(packageDir, deps);
  } catch (error) {
    if (!(error instanceof RunnerListException)) throw error;

    const findings = await unsupportedRunnerFindings(resolve(packageDir), deps);

    if (findings.length === 0) throw error;

    return findings;
  }
};
