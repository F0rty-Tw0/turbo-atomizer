import { join, resolve } from 'node:path';

import { queryTurboFacts } from './doctor-turbo-facts.ts';
import { generatedPackageFor } from '../../init/utils/generated-package.util.ts';
import { loadAtomizerConfig } from '../../shared/config/domain-logic/atomizer-config.ts';
import type { DescribeOptions, RunnerEntries } from '../../shared/runner/common/runner.type.ts';
import { getRunner } from '../../shared/runner/domain-logic/runner-registry.ts';
import { readTurboJson } from '../../shared/turbo/data-access/turbo-json.store.ts';
import { getTurboVersion } from '../../shared/turbo/data-access/turbo-version.path.ts';
import { findWorkspaceRoot } from '../../shared/turbo/data-access/workspace-root.store.ts';
import { readPackageName } from '../../shared/workspace/data-access/package-name.store.ts';
import type { AtomsDiff } from '../../sync/common/atoms-diff.type.ts';
import { HelperMissingException } from '../../sync/common/helper-missing.exception.ts';
import { SpecRejectedException } from '../../sync/common/spec-rejected.exception.ts';
import { syncPackage } from '../../sync/domain-logic/sync.ts';
import { toListLine } from '../../sync/utils/list-line.util.ts';
import type { DoctorDeps, DoctorFacts, TurboScan } from '../common/doctor-facts.type.ts';
import { PackageNameMissingException } from '../common/package-name-missing.exception.ts';
import { hasFutureFlag } from '../utils/doctor-facts.util.ts';

type SyncStatus = {
  readonly stale: AtomsDiff | undefined;
  readonly rejectedSpecs: string[];
};

const ATOMS_TURBO_JSON = 'turbo.json';

const TASK_COMMAND_FLAG = 'experimentalTaskCommand';

const AFFECTED_FLAG = 'affectedUsingTaskInputs';

const METADATA_ONLY: DescribeOptions = { captureServerEnv: false, listSpecs: false };

const UNKNOWN_SYNC_STATUS: SyncStatus = { stale: undefined, rejectedSpecs: [] };

/** `sync --check` (spec §6.4): a rejected spec or a missing helper becomes a fact for the checks, not a failure. */
const checkSync = async (packageDir: string, entries: RunnerEntries): Promise<SyncStatus> => {
  try {
    const result = await syncPackage(packageDir, { check: true, entries });
    const stale = result.stale ? result.diff : undefined;
    const status: SyncStatus = { stale, rejectedSpecs: [] };

    return status;
  } catch (error) {
    if (error instanceof HelperMissingException) return UNKNOWN_SYNC_STATUS;

    if (!(error instanceof SpecRejectedException)) throw error;

    const rejectedSpec = toListLine(error.file, packageDir);
    const status: SyncStatus = { stale: undefined, rejectedSpecs: [rejectedSpec] };

    return status;
  }
};

/** Gathers everything doctor checks for one test package (spec §6.4); nothing here decides a finding. */
export const gatherDoctorFacts = async (packageDir: string, deps: DoctorDeps): Promise<DoctorFacts> => {
  const absPackageDir = resolve(packageDir);
  const packageName = await readPackageName(absPackageDir);

  if (packageName === undefined) throw new PackageNameMissingException(absPackageDir);

  const { config } = await loadAtomizerConfig(absPackageDir);
  const runner = getRunner(config.runner, deps.entries);
  const root = await findWorkspaceRoot(absPackageDir);
  const rootPackageDir = toListLine(absPackageDir, root);
  const { stale, rejectedSpecs } = await checkSync(absPackageDir, deps.entries);
  const listing = await runner.describe(absPackageDir, config.configFile, METADATA_ONLY);
  const testTurboJson = await readTurboJson(absPackageDir);
  const rootTurboJson = await readTurboJson(root);
  const turbo = await getTurboVersion(root);
  const runnerVersion = runner.version(absPackageDir);
  const taskCommandFlagSet = hasFutureFlag(rootTurboJson, TASK_COMMAND_FLAG);
  const atomsFile = join(root, config.generatedPackage, ATOMS_TURBO_JSON);
  const isStale = stale !== undefined;
  const scan: TurboScan = {
    atomsFile,
    isQueryable: taskCommandFlagSet,
    isStale,
    packageDir: rootPackageDir,
    packageName,
    root,
    task: config.task
  };
  const { dependencyTasks, outsideImports, turboQueryFailure } = await queryTurboFacts(scan, deps);
  const generated = generatedPackageFor(packageName, absPackageDir);
  const versions = { runner: runnerVersion, turbo };
  const facts: DoctorFacts = {
    packageDir: rootPackageDir,
    task: config.task,
    stale,
    rejectedSpecs,
    metadata: listing.metadata,
    testTurboJson,
    generatedName: generated.name,
    taskCommandFlagSet,
    affectedFlagSet: hasFutureFlag(rootTurboJson, AFFECTED_FLAG),
    runnerName: config.runner,
    versions,
    dependsOn: config.dependsOn,
    dependencyTasks,
    outsideImports,
    extraInputs: config.extraInputs,
    turboQueryFailure
  };

  return facts;
};
