import type { AtomizerConfig, LoadedAtomizerConfig } from '../../shared/config/common/atomizer-config.type.ts';
import type { Runner, RunnerEntries, RunnerName } from '../../shared/runner/common/runner.type.ts';
import type { JsonEdit, TurboJsonContent } from '../../shared/turbo/common/turbo-json.type.ts';
import type { PackageManager } from '../../shared/workspace/common/workspace.type.ts';
import type { SyncResult } from '../../sync/common/sync.type.ts';

export type InitOptions = {
  readonly cliVersion: string;
  readonly entries: RunnerEntries;
  /** Generated package dir relative to the workspace root; default `tools/<test-package-dir-basename>-atoms`. */
  readonly generatedDir?: string | undefined;
  readonly packageDir: string;
  /** The value of `--runner`; without it the package's config files decide. */
  readonly runnerName?: RunnerName | undefined;
};

export type InitHandlerOptions = {
  readonly cliVersion: string;
  readonly entries: RunnerEntries;
  readonly generatedDir?: string | undefined;
  readonly runnerName?: RunnerName | undefined;
};

/** What init found in the package for one runner. */
export type RunnerCandidate = {
  /** The first of the runner's config files that exists in the package. */
  readonly configFile: string | undefined;
  readonly name: RunnerName;
};

/** The runner init picked, with the atomizer config it belongs to. */
export type InitRunner = {
  readonly loaded: LoadedAtomizerConfig;
  readonly runner: Runner;
};

export type PeerVersions = {
  readonly runner: string;
  readonly turbo: string;
};

export type InstallRunner = (root: string, pm: PackageManager) => Promise<void>;

export type PeerVersionsReader = (root: string, packageDir: string, runner: Pick<Runner, 'version'>) => Promise<PeerVersions>;

/** The side effects init does not run itself, injected so domain logic is tested without installing. */
export type InitDeps = {
  readonly install: InstallRunner;
  readonly versions: PeerVersionsReader;
};

export type GeneratedPackage = {
  readonly name: string;
  readonly dir: string;
};

export type GeneratedPackageFiles = {
  readonly packageJson: string;
  readonly turboJson: string;
};

type TurboJsonCreatePlan = {
  readonly kind: 'create';
  readonly content: TurboJsonContent;
};

type TurboJsonEditPlan = {
  readonly kind: 'edit';
  readonly edits: JsonEdit[];
};

type TurboJsonUnchangedPlan = {
  readonly kind: 'unchanged';
};

type TurboJsonConflictPlan = {
  readonly kind: 'conflict';
  readonly message: string;
};

/** What init step 8 does to the test package's turbo.json. */
export type TurboJsonPlan = TurboJsonConflictPlan | TurboJsonCreatePlan | TurboJsonEditPlan | TurboJsonUnchangedPlan;

/** Everything init checked before its first write (spec §6.1 steps 1, 2, 4 and the step 8 conflicts). */
export type InitPlan = {
  readonly cliVersion: string;
  readonly config: AtomizerConfig;
  readonly generated: GeneratedPackage;
  readonly packageDir: string;
  readonly packageName: string;
  readonly pm: PackageManager;
  readonly root: string;
  readonly runner: Runner;
  readonly turboJsonPlan: TurboJsonPlan;
  readonly warnings: string[];
};

/** What init did to one test package (spec §6.1 step 12). */
export type InitReport = {
  /** Files init wrote; empty on a re-run, which also skips the install. */
  readonly changes: string[];
  readonly lockfile: string;
  /** The remaining setup steps when sync was skipped (step 11); empty when it ran. */
  readonly nextSteps: string[];
  readonly packageDir: string;
  readonly sync: SyncResult | undefined;
  readonly warnings: string[];
};
