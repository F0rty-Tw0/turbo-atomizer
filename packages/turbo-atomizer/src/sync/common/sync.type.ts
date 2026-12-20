import type { RunnerEntries } from '../../shared/runner/common/runner.type.ts';
import type { AtomsDiff } from './atoms-diff.type.ts';

export type SyncOptions = {
  readonly check: boolean;
  readonly entries: RunnerEntries;
};

export type SyncResult = {
  readonly diff: AtomsDiff;
  readonly stale: boolean;
  readonly written: boolean;
};
