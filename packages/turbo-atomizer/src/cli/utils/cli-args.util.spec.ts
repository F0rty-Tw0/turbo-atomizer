import { describe, expect, it } from 'vitest';

import { CLI_USAGE } from '../common/cli.const.ts';
import type { CliCommand } from '../common/cli.type.ts';
import { parseCliArgs } from './cli-args.util.ts';

describe('FEATURE: CLI arguments', () => {
  describe('GIVEN the sync command', () => {
    it('WHEN --check and --package are passed THEN both are read', () => {
      const expected: CliCommand = { command: 'sync', check: true, package: 'apps/e' };

      const command = parseCliArgs(['sync', '--check', '--package', 'apps/e']);

      expect(command).toStrictEqual(expected);
    });

    it('WHEN no option is passed THEN check is false and no package is set', () => {
      const expected: CliCommand = { command: 'sync', check: false, package: undefined };

      const command = parseCliArgs(['sync']);

      expect(command).toStrictEqual(expected);
    });

    it('WHEN --package uses the = form THEN its value is read', () => {
      const expected: CliCommand = { command: 'sync', check: false, package: 'apps/e' };

      const command = parseCliArgs(['sync', '--package=apps/e']);

      expect(command).toStrictEqual(expected);
    });
  });

  describe('GIVEN the init command', () => {
    it('WHEN --package and --generated-dir are passed THEN both are read', () => {
      const expected: CliCommand = { command: 'init', generatedDir: 'tools/e2e-atoms', package: 'apps/e', runner: undefined };

      const command = parseCliArgs(['init', '--package', 'apps/e', '--generated-dir', 'tools/e2e-atoms']);

      expect(command).toStrictEqual(expected);
    });

    it('WHEN no option is passed THEN neither is set', () => {
      const expected: CliCommand = { command: 'init', generatedDir: undefined, package: undefined, runner: undefined };

      const command = parseCliArgs(['init']);

      expect(command).toStrictEqual(expected);
    });

    it('WHEN --runner vitest is passed THEN the runner is read', () => {
      const command = parseCliArgs(['init', '--runner', 'vitest']);

      expect(command).toMatchObject({ command: 'init', runner: 'vitest' });
    });

    it('WHEN --runner names an unknown runner THEN a usage error with exit code 2 lists the known ones', () => {
      const command = parseCliArgs(['init', '--runner', 'mocha']);

      expect(command).toStrictEqual({
        command: 'usage',
        exitCode: 2,
        message: `turbo-atomizer: unknown runner "mocha"; use playwright or vitest\n\n${CLI_USAGE}`
      });
    });
  });

  describe('GIVEN the doctor command', () => {
    it('WHEN --package is passed THEN it is read', () => {
      const expected: CliCommand = { command: 'doctor', package: 'apps/e' };

      const command = parseCliArgs(['doctor', '--package', 'apps/e']);

      expect(command).toStrictEqual(expected);
    });

    it('WHEN the sync-only --check is passed THEN it is a usage error with exit code 2', () => {
      const command = parseCliArgs(['doctor', '--check']);

      expect(command).toMatchObject({ command: 'usage', exitCode: 2 });
    });
  });

  describe('GIVEN the merge-reports command', () => {
    it('WHEN --package is passed THEN it is read', () => {
      const expected: CliCommand = { command: 'merge-reports', package: 'apps/e' };

      const command = parseCliArgs(['merge-reports', '--package', 'apps/e']);

      expect(command).toStrictEqual(expected);
    });
  });

  describe('GIVEN the affected command', () => {
    it('WHEN --package and args after -- are passed THEN the package is read and the args are forwarded', () => {
      const expected: CliCommand = { command: 'affected', forwarded: ['--concurrency=2'], package: 'apps/e' };

      const command = parseCliArgs(['affected', '--package', 'apps/e', '--', '--concurrency=2']);

      expect(command).toStrictEqual(expected);
    });

    it('WHEN no option is passed THEN nothing is forwarded and no package is set', () => {
      const expected: CliCommand = { command: 'affected', forwarded: [], package: undefined };

      const command = parseCliArgs(['affected']);

      expect(command).toStrictEqual(expected);
    });

    it('WHEN args after -- look like atomizer options THEN they are forwarded untouched', () => {
      const expected: CliCommand = { command: 'affected', forwarded: ['--package', 'x', '--', '--help'], package: undefined };

      const command = parseCliArgs(['affected', '--', '--package', 'x', '--', '--help']);

      expect(command).toStrictEqual(expected);
    });

    it('WHEN a positional argument comes before -- THEN it is a usage error with exit code 2', () => {
      const namesArgument: unknown = expect.stringContaining('apps/e');

      const command = parseCliArgs(['affected', 'apps/e', '--', '--concurrency=2']);

      expect(command).toMatchObject({ command: 'usage', exitCode: 2, message: namesArgument });
    });
  });

  describe('GIVEN a top-level flag', () => {
    it('WHEN --version is passed THEN the version command is returned', () => {
      const expected: CliCommand = { command: 'version' };

      const command = parseCliArgs(['--version']);

      expect(command).toStrictEqual(expected);
    });

    it('WHEN --help is passed THEN the usage is returned with exit code 0', () => {
      const expected: CliCommand = { command: 'usage', exitCode: 0, message: CLI_USAGE };

      const command = parseCliArgs(['--help']);

      expect(command).toStrictEqual(expected);
    });

    it('WHEN --help follows a command THEN the usage is returned with exit code 0', () => {
      const expected: CliCommand = { command: 'usage', exitCode: 0, message: CLI_USAGE };

      const command = parseCliArgs(['sync', '--help']);

      expect(command).toStrictEqual(expected);
    });
  });

  describe('GIVEN invalid input', () => {
    it('WHEN the command is unknown THEN a usage error with exit code 2 names it', () => {
      const command = parseCliArgs(['nope']);

      expect(command).toStrictEqual({
        command: 'usage',
        exitCode: 2,
        message: `turbo-atomizer: unknown command "nope"\n\n${CLI_USAGE}`
      });
    });

    it('WHEN no command is given THEN it is a usage error with exit code 2', () => {
      const command = parseCliArgs([]);

      expect(command).toStrictEqual({ command: 'usage', exitCode: 2, message: `turbo-atomizer: missing command\n\n${CLI_USAGE}` });
    });

    it('WHEN an unknown option is passed THEN a usage error with exit code 2 names it', () => {
      const namesOption: unknown = expect.stringContaining('--bogus');

      const command = parseCliArgs(['sync', '--bogus']);

      expect(command).toMatchObject({ command: 'usage', exitCode: 2, message: namesOption });
    });

    it('WHEN --package has no value THEN it is a usage error with exit code 2', () => {
      const namesOption: unknown = expect.stringContaining('--package');

      const command = parseCliArgs(['sync', '--package']);

      expect(command).toMatchObject({ command: 'usage', exitCode: 2, message: namesOption });
    });

    it('WHEN a positional argument follows the command THEN it is a usage error with exit code 2', () => {
      const namesArgument: unknown = expect.stringContaining('apps/e');

      const command = parseCliArgs(['sync', 'apps/e']);

      expect(command).toMatchObject({ command: 'usage', exitCode: 2, message: namesArgument });
    });

    it('WHEN args after -- follow a command other than affected THEN it is a usage error with exit code 2', () => {
      const command = parseCliArgs(['sync', '--', '--concurrency=2']);

      expect(command).toMatchObject({ command: 'usage', exitCode: 2 });
    });

    it('WHEN the usage is printed THEN it lists the affected command', () => {
      expect(CLI_USAGE).toContain('  affected ');
    });
  });
});
