import type { RunnerName } from '../../shared/runner/common/runner.type.ts';
import type { RunnerCandidate } from '../common/init.type.ts';

const hasOwnConfig = ({ configFile, name }: RunnerCandidate): boolean => {
  return configFile?.startsWith(`${name}.config.`) === true;
};

const hasConfig = ({ configFile }: RunnerCandidate): boolean => configFile !== undefined;

/**
 * The runners a package is set up for. A config file named after its runner wins over a shared one: a `vite.config.ts` beside a
 * Playwright config belongs to the app, so it counts only when nothing else is there.
 */
export const detectRunners = (candidates: RunnerCandidate[]): RunnerName[] => {
  const named = candidates.filter(hasOwnConfig);
  const shared = candidates.filter(hasConfig);
  const found = named.length > 0 ? named : shared;

  return found.map((candidate): RunnerName => candidate.name);
};
