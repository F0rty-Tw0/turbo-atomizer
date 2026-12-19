import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { runnerEntriesOf } from './runner-entries.util.ts';

describe('FEATURE: runner entries', (): void => {
  describe('GIVEN a dist dir', (): void => {
    it('WHEN the entries are built THEN the reporters are the bundled .cjs files and the vitest scripts are .js', (): void => {
      const entries = runnerEntriesOf('/dist', 'js');

      expect(entries).toStrictEqual({
        countReporter: join('/dist', 'count-reporter.cjs'),
        statusReporter: join('/dist', 'merge-status-reporter.cjs'),
        vitestList: join('/dist', 'vitest-list.js'),
        vitestMerge: join('/dist', 'vitest-merge.js'),
        vitestRun: join('/dist', 'vitest-run.js')
      });
    });
  });

  describe('GIVEN a source dir', (): void => {
    it('WHEN the entries are built THEN they are the .ts sources', (): void => {
      const entries = runnerEntriesOf('/src', 'ts');

      expect(entries).toStrictEqual({
        countReporter: join('/src', 'count-reporter.ts'),
        statusReporter: join('/src', 'merge-status-reporter.ts'),
        vitestList: join('/src', 'vitest-list.ts'),
        vitestMerge: join('/src', 'vitest-merge.ts'),
        vitestRun: join('/src', 'vitest-run.ts')
      });
    });
  });
});
