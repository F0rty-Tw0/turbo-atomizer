import type { RunnerName } from '../../runner/common/runner.type.ts';

type UncachedConfig = {
  readonly commitEnv?: string;
  readonly patterns: string[];
};

type ServerConfig = {
  readonly idleMs: number;
};

/** The atomizer config with every default filled in; `atomizerConfigSchema` describes each field. */
export type AtomizerConfig = {
  /** The test tool's config file, relative to the test package. */
  readonly configFile: string;
  readonly dependsOn: string[];
  readonly env: string[];
  readonly extraInputs: string[];
  readonly failOnFlaky: boolean;
  readonly generatedPackage: string;
  readonly passThroughEnv: string[];
  readonly runner: RunnerName;
  readonly server: ServerConfig;
  readonly snapshotGlobs: string[];
  readonly specGlobs: string[];
  readonly task: string;
  readonly uncached: UncachedConfig;
};

type ResolvedField = 'configFile' | 'generatedPackage' | 'snapshotGlobs';

type OptionalFields = {
  readonly generatedPackage?: string;
  readonly playwrightConfig?: string;
  readonly snapshotGlobs?: string[];
  readonly vitestConfig?: string;
};

/** What the schema returns: the fields whose default depends on the package or the runner can still be missing. */
export type ParsedAtomizerConfig = Omit<AtomizerConfig, ResolvedField> & OptionalFields;

/** Where the config came from; `default` means the package has none. */
export type AtomizerConfigSource = 'default' | 'file' | 'package-json';

export type LoadedAtomizerConfig = {
  readonly config: AtomizerConfig;
  /** Whether the config sets `playwrightConfig` or `vitestConfig`; when it does not, `configFile` was looked up. */
  readonly hasConfigFileField: boolean;
  /** Whether the config sets `generatedPackage`; when it does not, `config` holds the derived default. */
  readonly hasGeneratedPackage: boolean;
  readonly source: AtomizerConfigSource;
};
