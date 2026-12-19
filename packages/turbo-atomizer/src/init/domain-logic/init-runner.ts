import { existsSync } from 'node:fs';
import { join } from 'node:path';

import type { LoadedAtomizerConfig } from '../../shared/config/common/atomizer-config.type.ts';
import { findRunnerConfig } from '../../shared/config/data-access/atomizer-config.store.ts';
import { defaultAtomizerConfig, loadAtomizerConfig } from '../../shared/config/domain-logic/atomizer-config.ts';
import { RUNNER_DEFAULTS } from '../../shared/runner/common/runner-defaults.const.ts';
import { runnerNameSchema } from '../../shared/runner/common/runner-name.schema.ts';
import type { RunnerName } from '../../shared/runner/common/runner.type.ts';
import { getRunner } from '../../shared/runner/domain-logic/runner-registry.ts';
import { InitConflictException } from '../common/init-conflict.exception.ts';
import type { InitOptions, InitRunner, RunnerCandidate } from '../common/init.type.ts';
import { detectRunners } from '../utils/runner-detect.util.ts';

const RUNNER_NAMES: RunnerName[] = runnerNameSchema.unwrap().options;

const findCandidates = (packageDir: string): RunnerCandidate[] => {
  return RUNNER_NAMES.map((name): RunnerCandidate => {
    const configFile = findRunnerConfig(packageDir, RUNNER_DEFAULTS[name]);
    const candidate: RunnerCandidate = { configFile, name };

    return candidate;
  });
};

/** `vite.config.ts` and its siblings become one `vite.config.*`. */
const configPatterns = (names: RunnerName[]): string => {
  const configFiles = names.flatMap((name): string[] => RUNNER_DEFAULTS[name].configFiles);
  const patterns = new Set(configFiles.map((file): string => file.replace(/\.[^.]+$/, '.*')));
  const uniquePatterns = [...patterns];

  return uniquePatterns.join(', ');
};

const noConfigFile = (packageDir: string, names: RunnerName[]): InitConflictException => {
  const details = `has no config file (looked for ${configPatterns(names)}); run init in the test package or pass --package <dir>.`;

  return new InitConflictException(packageDir, details);
};

const severalRunners = (packageDir: string, names: RunnerName[]): InitConflictException => {
  const labels = names.map((name): string => RUNNER_DEFAULTS[name].label).join(' and ');
  const flags = names.map((name): string => `--runner ${name}`).join(' or ');

  return new InitConflictException(packageDir, `has config files of ${labels}; pass ${flags}.`);
};

/** Without an atomizer config: `--runner` when it is given, else the one runner whose config file is there. */
const pickRunnerName = (packageDir: string, candidates: RunnerCandidate[], requested: RunnerName | undefined): RunnerName => {
  if (requested !== undefined) {
    const hasConfigFile = candidates.some(({ configFile, name }): boolean => name === requested && configFile !== undefined);

    if (!hasConfigFile) throw noConfigFile(packageDir, [requested]);

    return requested;
  }

  const [detected, ...others] = detectRunners(candidates);

  if (detected === undefined) throw noConfigFile(packageDir, RUNNER_NAMES);

  if (others.length > 0) throw severalRunners(packageDir, [detected, ...others]);

  return detected;
};

/** A config file that the package names itself is a wrong path, not a wrong runner, so no other runner is suggested then. */
const missingConfigFile = (packageDir: string, loaded: LoadedAtomizerConfig, candidates: RunnerCandidate[]): InitConflictException => {
  const { configFile, runner } = loaded.config;
  const other = candidates.find((candidate): boolean => candidate.name !== runner && candidate.configFile !== undefined);

  if (other?.configFile !== undefined && !loaded.hasConfigFileField) {
    return new InitConflictException(
      packageDir,
      `has no ${configFile}; found ${other.configFile}, so set "runner": "${other.name}" in the atomizer config.`
    );
  }

  const { configField } = RUNNER_DEFAULTS[runner];

  return new InitConflictException(packageDir, `has no ${configFile}; set "${configField}" in the atomizer config to the right file.`);
};

/** The package's own atomizer config decides; `--runner` may only repeat it, because init never edits an existing config. */
const requireConfiguredRunner = (
  packageDir: string,
  loaded: LoadedAtomizerConfig,
  candidates: RunnerCandidate[],
  requested: RunnerName | undefined
): void => {
  const { configFile, runner } = loaded.config;
  const differs = requested !== undefined && requested !== runner;

  if (differs) {
    throw new InitConflictException(
      packageDir,
      `the atomizer config uses the ${runner} runner, but --runner is ${requested}; set "runner": "${requested}" in the atomizer config or drop --runner.`
    );
  }

  const hasConfigFile = existsSync(join(packageDir, configFile));

  if (!hasConfigFile) throw missingConfigFile(packageDir, loaded, candidates);
};

const resolveLoadedConfig = async (packageDir: string, requested: RunnerName | undefined): Promise<LoadedAtomizerConfig> => {
  const loaded = await loadAtomizerConfig(packageDir);
  const candidates = findCandidates(packageDir);

  if (loaded.source === 'default') {
    const name = pickRunnerName(packageDir, candidates, requested);

    return defaultAtomizerConfig(packageDir, name);
  }

  requireConfiguredRunner(packageDir, loaded, candidates, requested);

  return loaded;
};

/** Picks the runner of the package and checks that its config file exists, before the peer checks and the first write. */
export const resolveInitRunner = async (packageDir: string, options: InitOptions): Promise<InitRunner> => {
  const loaded = await resolveLoadedConfig(packageDir, options.runnerName);
  const runner = getRunner(loaded.config.runner, options.entries);
  const initRunner: InitRunner = { loaded, runner };

  return initRunner;
};
