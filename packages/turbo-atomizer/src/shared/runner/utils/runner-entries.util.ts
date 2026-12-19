import { join } from 'node:path';

import type { RunnerEntries } from '../common/runner.type.ts';

/** The entry modules in `dir`: `js` names the built files in dist, `ts` the sources that specs run. */
export const runnerEntriesOf = (dir: string, extension: 'js' | 'ts'): RunnerEntries => {
  const reporterExtension = extension === 'js' ? 'cjs' : 'ts';
  const entries: RunnerEntries = {
    countReporter: join(dir, `count-reporter.${reporterExtension}`),
    statusReporter: join(dir, `merge-status-reporter.${reporterExtension}`),
    vitestList: join(dir, `vitest-list.${extension}`),
    vitestMerge: join(dir, `vitest-merge.${extension}`),
    vitestRun: join(dir, `vitest-run.${extension}`)
  };

  return entries;
};
