import type { SpawnSyncReturns } from 'node:child_process';

import type { ReleaseBump } from '../../common/release.type.ts';

export type ReleaseScenario = {
  readonly changelog: () => string;
  readonly commit: (subject: string, file?: string, body?: string) => void;
  readonly dispose: () => void;
  readonly githubOutput: () => string;
  /** Prepares a release as test setup; throws with the command's stderr when it fails. */
  readonly release: (bump: ReleaseBump) => void;
  readonly run: (...args: string[]) => SpawnSyncReturns<string>;
  readonly tags: () => string[];
  readonly version: () => string;
};
