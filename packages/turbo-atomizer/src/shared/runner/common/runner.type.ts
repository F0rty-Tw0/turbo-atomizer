import type { DoctorFinding } from '../../../doctor/common/doctor-finding.type.ts';
import type { ExecArgs, SlugPaths } from '../../../exec/common/exec.type.ts';
import type { AtomizerMetadata } from '../../atomizer/common/atomizer.type.ts';
import type { SpecListing } from '../../playwright/common/spec-listing.type.ts';
import type { PeerVersionFinding } from '../../workspace/common/workspace.type.ts';

export type RunnerName = 'playwright' | 'vitest';

/** Absolute paths of the modules a runner loads into the test tool, and of the scripts it starts as child processes. */
export type RunnerEntries = {
  readonly countReporter: string;
  readonly statusReporter: string;
  readonly vitestList: string;
  readonly vitestMerge: string;
  readonly vitestRun: string;
};

export type DescribeOptions = {
  readonly captureServerEnv: boolean;
  readonly listSpecs: boolean;
};

type RunnerArgs = {
  readonly failOnFlaky: boolean;
  /** Playwright keeps `--fail-on-flaky-tests` in here, vitest does not. */
  readonly runnerArgs: string[];
};

export type RunnerExecArgs = Omit<ExecArgs, 'playwrightArgs'> & RunnerArgs;

/** One spec file's run, after exec reset its slug dir and leased the servers. */
export type FileRun = {
  readonly args: RunnerExecArgs;
  readonly configFile: string;
  readonly leaseEnv: Record<string, string>;
  readonly packageDir: string;
  readonly paths: SlugPaths;
};

/** One merge of the blobs already collected in `blobDir`. */
export type MergeInput = {
  readonly blobDir: string;
  readonly configFile: string;
  readonly metadata: AtomizerMetadata;
  readonly packageDir: string;
  readonly rootDir: string;
};

/** Everything the common code needs from a test tool: its operations, then its traits. */
export type Runner = {
  readonly describe: (packageDir: string, configFile: string, options: DescribeOptions) => Promise<SpecListing>;
  readonly mergeReports: (input: MergeInput) => Promise<number>;
  readonly runFile: (run: FileRun) => Promise<number>;
  readonly version: (packageDir: string) => string;

  readonly blobFile: string;
  readonly carrierSnapshotInput: (taskPath: string) => string;
  readonly checkMetadata: (metadata: AtomizerMetadata | undefined) => DoctorFinding[];
  readonly checkVersion: (version: string) => PeerVersionFinding[];
  /** Last in the generated command. */
  readonly closingFlags: string[];
  /** Before `--config` in the generated command. */
  readonly commandFlags: (metadata: AtomizerMetadata) => string[];
  readonly configField: 'playwrightConfig' | 'vitestConfig';
  readonly configFiles: string[];
  readonly name: RunnerName;
  readonly nextSteps: (configFile: string, packageName: string) => string[];
  readonly packageName: '@playwright/test' | 'vitest';
  /** Throws on an argument the runner rejects. */
  readonly parseExecArgs: (argv: string[], envArgs: string[]) => RunnerExecArgs;
  readonly snapshotGlobs: string[];
  readonly toListLine: (absPath: string, rootDir: string, packageDir: string) => string;
  readonly validateListLine: (line: string) => string | undefined;
};

type RunnerConfigFacts = {
  /** Never empty, because the first one is the default. */
  readonly configFiles: [string, ...string[]];
  /** The test tool's name in messages. */
  readonly label: string;
};

/** What loading the config needs to know about a runner, before the `Runner` exists. */
export type RunnerDefaults = Pick<Runner, 'configField' | 'configFiles' | 'snapshotGlobs'> & RunnerConfigFacts;
