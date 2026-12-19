import { ATOMIZER_RUNNER_FLAG_PREFIX, FAIL_ON_FLAKY_FLAG } from '../../atomizer/common/atomizer.const.ts';
import type { RunnerExecArgs } from '../../runner/common/runner.type.ts';
import {
  VITEST_FILTER_OPTIONS,
  VITEST_OPTION_ALIASES,
  VITEST_REPEATABLE_OPTIONS,
  VITEST_REPORTER_OPTION,
  VITEST_UPDATE_MODES,
  VITEST_UPDATE_OPTIONS,
  VITEST_VALUE_OPTIONS
} from '../common/vitest-options.const.ts';

type UserArg = {
  readonly name: string;
  readonly tokens: string[];
  readonly value: string | undefined;
};

type SplitToken = {
  /** The text after the first `=`. */
  readonly attached: string | undefined;
  readonly name: string;
};

const END_FLAG = `${ATOMIZER_RUNNER_FLAG_PREFIX}vitest`;

const CONFIG_PREFIX = '--config=';

const notAccepted = (arg: string): Error => {
  const options = [...VITEST_VALUE_OPTIONS, ...VITEST_UPDATE_OPTIONS];
  const accepted = options.join(', ');

  return new Error(`"${arg}" is not accepted for vitest; use one of: ${accepted}`);
};

const splitToken = (token: string): SplitToken => {
  const isOption = token.startsWith('-');
  const separatorIndex = token.indexOf('=');

  if (!isOption || separatorIndex === -1) {
    const whole: SplitToken = { attached: undefined, name: token };

    return whole;
  }

  const name = token.slice(0, separatorIndex);
  const attached = token.slice(separatorIndex + 1);
  const split: SplitToken = { attached, name };

  return split;
};

const parseValueOption = (token: string, split: SplitToken, queue: string[]): UserArg => {
  const { attached, name } = split;

  if (attached === '') throw new Error(`"${name}" needs a value`);

  if (attached !== undefined) {
    const attachedArg: UserArg = { name, tokens: [token], value: attached };

    return attachedArg;
  }

  const value = queue.shift();
  const isOption = value?.startsWith('-');

  if (value === undefined || value === '' || isOption) throw new Error(`"${name}" needs a value`);

  const arg: UserArg = { name, tokens: [token, value], value };

  return arg;
};

const parseUpdateOption = (token: string, split: SplitToken, queue: string[]): UserArg => {
  const { attached, name } = split;
  const candidate = attached ?? queue[0];
  const mode = VITEST_UPDATE_MODES.find((known) => known === candidate);

  if (attached !== undefined && mode === undefined) throw notAccepted(token);

  if (attached !== undefined || mode === undefined) {
    const single: UserArg = { name, tokens: [token], value: mode };

    return single;
  }

  queue.shift();

  const arg: UserArg = { name, tokens: [token, mode], value: mode };

  return arg;
};

const parseNext = (token: string, queue: string[]): UserArg => {
  const split = splitToken(token);
  const isValueOption = VITEST_VALUE_OPTIONS.includes(split.name);

  if (isValueOption) return parseValueOption(token, split, queue);

  const isUpdateOption = VITEST_UPDATE_OPTIONS.includes(split.name);

  if (isUpdateOption) return parseUpdateOption(token, split, queue);

  throw notAccepted(split.name);
};

const parseUserArgs = (tokens: string[]): UserArg[] => {
  const queue = [...tokens];
  const seen = new Set<string>();
  const userArgs: UserArg[] = [];

  for (let token = queue.shift(); token !== undefined; token = queue.shift()) {
    const userArg = parseNext(token, queue);
    const fullName = VITEST_OPTION_ALIASES[userArg.name] ?? userArg.name;
    const isRepeated = seen.has(fullName);
    const isRepeatable = VITEST_REPEATABLE_OPTIONS.includes(fullName);

    if (isRepeated && !isRepeatable) throw new Error(`"${userArg.name}" is given twice`);

    seen.add(fullName);
    userArgs.push(userArg);
  }

  return userArgs;
};

const isReporterArg = (arg: UserArg): boolean => {
  return arg.name === VITEST_REPORTER_OPTION;
};

/**
 * Parses exec's argv for a vitest file task. The first `--atomizer-runner=vitest` ends the part sync generated; the args
 * after it and `envArgs`, the parsed `TURBO_ATOMIZER_ARGS`, are the user's. Throws on a user arg that is not on the list.
 */
export const parseVitestExecArgs = (argv: string[], envArgs: string[]): RunnerExecArgs => {
  const endIndex = argv.indexOf(END_FLAG);
  const generatedCount = Math.max(endIndex, 0);
  const [taskPath, listLine, ...flags] = argv.slice(0, generatedCount);

  if (taskPath === undefined || listLine === undefined) {
    throw new Error(`exec needs <task path> <list line> ... ${END_FLAG}, got: ${argv.join(' ')}`);
  }

  const forwardedArgs = argv.slice(endIndex + 1);
  const userArgs = parseUserArgs([...envArgs, ...forwardedArgs]);
  const configFlag = flags.find((flag) => flag.startsWith(CONFIG_PREFIX));
  const configFile = configFlag?.slice(CONFIG_PREFIX.length);
  const failOnFlaky = flags.includes(FAIL_ON_FLAKY_FLAG);
  const forwardedReporters = userArgs.filter(isReporterArg).flatMap((arg) => arg.value ?? []);
  const runnerArgs = userArgs.filter((arg) => !isReporterArg(arg)).flatMap((arg) => arg.tokens);
  const hasFilter = userArgs.some((arg) => VITEST_FILTER_OPTIONS.includes(arg.name));
  const execArgs: RunnerExecArgs = {
    configFile,
    failOnFlaky,
    forwardedReporters,
    hasFilter,
    listLine,
    needsBlob: false,
    runnerArgs,
    taskPath
  };

  return execArgs;
};
