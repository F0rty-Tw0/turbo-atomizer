import type { SlugPaths } from '../../../exec/common/exec.type.ts';

/** Where the reports of one file task go. */
type ReportPaths = Pick<SlugPaths, 'blob' | 'html' | 'json' | 'junit'>;

/** A built-in reporter's name or a module path, alone or with its options. */
export type ReporterEntry = string | [string, Record<string, unknown>];

/** One spec file's run: every report goes to `paths`, and a blob is added for the merge. */
type FileReporterOptions = {
  readonly addReporters: string[];
  readonly defaultReporters: ReporterEntry[];
  readonly mode: 'file';
  readonly paths: ReportPaths;
};

/** The merge of all blobs: blob is removed and the config's own report paths stay. */
type MergeReporterOptions = {
  readonly defaultReporters: ReporterEntry[];
  readonly mode: 'merge';
};

export type VitestReporterPluginOptions = FileReporterOptions | MergeReporterOptions;

/** The part of a vitest config's `test` the plugin reads and changes. */
export type VitestTestConfig = {
  readonly coverage?: object | undefined;
  /** One reporter or a list of them; a reporter is a name, a `[name, options]` pair or an instance. */
  readonly reporters?: object | string | undefined;
};

type VitestUserConfig = {
  readonly test?: VitestTestConfig | undefined;
};

/** The part of a Vite plugin used here, so this package needs no dependency on vite. */
export type VitestReporterPlugin = {
  readonly config: (userConfig: VitestUserConfig) => void;
  readonly enforce: 'post';
  readonly name: string;
};

/** The JSON argument of the `vitest-merge` child script. */
export type VitestMergeInput = {
  readonly blobDir: string;
  readonly configFile: string;
  readonly packageDir: string;
};

/** The JSON argument of the `vitest-run` child script. */
export type VitestRunInput = {
  readonly addReporters: string[];
  readonly configFile: string;
  readonly failOnFlaky: boolean;
  readonly paths: ReportPaths;
  readonly runnerArgs: string[];
  readonly taskPath: string;
};
