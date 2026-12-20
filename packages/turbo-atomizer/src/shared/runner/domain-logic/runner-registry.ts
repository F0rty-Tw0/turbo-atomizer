import type { Runner, RunnerEntries, RunnerName } from '../common/runner.type.ts';
import { createPlaywrightRunner } from './playwright-runner.ts';
import { createVitestRunner } from './vitest-runner.ts';

/** The only place that picks a runner by name; the caller works with the result and never compares names. */
export const getRunner = (name: RunnerName, entries: RunnerEntries): Runner => {
  switch (name) {
    case 'playwright':
      return createPlaywrightRunner(entries);

    case 'vitest':
      return createVitestRunner(entries);
  }
};
