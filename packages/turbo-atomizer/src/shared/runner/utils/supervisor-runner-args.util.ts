import type { RunnerName } from '../common/runner.type.ts';

/** The args that end a supervisor's command line. The name is left out for Playwright, the supervisor's default runner. */
export const supervisorRunnerArgs = (name: RunnerName): string[] => {
  if (name === 'playwright') return [];

  return [name];
};
