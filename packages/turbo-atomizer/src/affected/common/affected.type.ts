/** The turbo and git calls `affected` makes, injected so domain logic is tested without spawning them. */
export type AffectedDeps = {
  readonly currentBranch: (root: string) => Promise<string | undefined>;
  readonly hasGitRef: (root: string, name: string) => Promise<boolean>;
  readonly queryAffectedTasks: (root: string, task: string) => Promise<string[]>;
  readonly runTurbo: (root: string, args: string[]) => Promise<number>;
};

export type AffectedOptions = {
  /** Args after `--`, appended to `turbo run`. */
  readonly forwarded: string[];
};
