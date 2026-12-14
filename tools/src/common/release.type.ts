export type ReleaseBump = 'patch' | 'minor' | 'major';

export type ReleaseCommand = 'plan' | 'prepare';

export type ReleaseCommit = {
  readonly breaking: boolean;
  readonly description: string;
  readonly scope: string | null;
  readonly type: string;
};
