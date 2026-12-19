import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { SlugPaths } from '../../../exec/common/exec.type.ts';
import { resetSlugDir } from '../../../exec/data-access/slug-dir.store.ts';
import { toAtomSlug } from '../../../sync/utils/atom-slug.util.ts';
import type { FixtureCopy } from '../../../test/common/fixture-copy.type.ts';
import { copyFixture } from '../../../test/utils/fixture-copy.spec.util.ts';
import { RUNNER_ENTRIES_STUB } from '../../runner/test/stubs/runner.stub.ts';
import type { VitestRunInput } from '../common/vitest-run.type.ts';
import { toVitestEnv } from '../utils/vitest-env.util.ts';

type ChildOutcome = {
  readonly code: number | null;
  readonly output: string;
};

type RunReports = {
  readonly paths: SlugPaths;
  /** From `report.json`, as package paths with `/`; empty when there is none. */
  readonly testFiles: string[];
};

type ChildRun = ChildOutcome & RunReports;

type ExitCodeRow = {
  readonly args: string[][];
  readonly code: number;
  readonly failOnFlaky: boolean;
  readonly file: string;
  readonly row: string;
  /** Text the output has to contain. */
  readonly says: string;
};

const RUN_TIMEOUT_MS = 60_000;
/** Ends a child that hangs, so a failing spec leaves none behind. */
const CHILD_TIMEOUT_MS = 25_000;
const ODD_FILE = 'src/mit leer/ünï.spec.ts';
const PASSING_SPEC = "import { test } from 'vitest';\n\ntest('adds', () => {});\n";
const ANY: string[][] = [[], ['-t', 'zzz-no-match']];
/** Where the fixture's config puts its reports, and vitest its coverage. */
const CONFIG_PATHS = ['root.json', 'own.xml', 'coverage'];
const SYNC_HINT = 'run turbo-atomizer sync';

const ROW: Omit<ExitCodeRow, 'args' | 'row'> = { code: 1, failOnFlaky: false, file: 'src/pass.spec.ts', says: '' };
const FLAKY_ROW: Omit<ExitCodeRow, 'row'> = { ...ROW, args: [[], ['-t', 'settles']], file: 'src/flaky.spec.ts' };

/** Spec 6.2, one line per row. `args` covers the columns "no filter arg" and "with a filter arg". */
const EXIT_CODE_ROWS: ExitCodeRow[] = [
  { ...ROW, row: 'all tests pass', args: [[], ['-t', 'adds']], code: 0 },
  { ...ROW, row: '-t matches no test', args: [['-t', 'zzz-no-match']], code: 0 },
  { ...ROW, row: 'a test fails', file: 'src/fail.spec.ts', args: [[], ['--project', 'one']], says: 'AssertionError' },
  { ...ROW, row: 'a hook fails', file: 'src/hook.spec.ts', args: [[], ['--project', 'one']], says: 'boom hook' },
  { ...ROW, row: 'the file holds no tests', file: 'src/empty.spec.ts', args: ANY, says: 'No test suite found' },
  { ...ROW, row: 'every test is skipped', file: 'src/skipped.spec.ts', args: ANY, code: 0 },
  { ...ROW, row: 'no project has the file', file: 'src/outside.spec.ts', args: [...ANY, ['--project', 'two']], says: SYNC_HINT },
  { ...ROW, row: '--project leaves the file out', args: [['--project', 'two']], code: 0, says: 'exiting with code 0' },
  { ...ROW, row: 'the spec file is missing', file: 'src/gone.spec.ts', args: [...ANY, ['--project', 'two']], says: SYNC_HINT },
  { ...FLAKY_ROW, row: 'a flaky test, failOnFlaky on', failOnFlaky: true, says: 'flaky test: settles' },
  { ...FLAKY_ROW, row: 'a flaky test, failOnFlaky off', code: 0 }
];

const testResultSchema = z.object({ name: z.string() });
const reportSchema = z.object({ testResults: z.array(testResultSchema) });

/** `runVitestFile` inherits stdio, so the child is started here to read what it prints. */
const spawnChild = async (packageDir: string, input: VitestRunInput): Promise<ChildOutcome> => {
  return new Promise((resolve, reject): void => {
    const args = [RUNNER_ENTRIES_STUB.vitestRun, JSON.stringify(input)];
    const env = toVitestEnv(process.env);
    const child = spawn(process.execPath, args, {
      cwd: packageDir,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: CHILD_TIMEOUT_MS
    });
    const chunks: Buffer[] = [];
    const keep = (chunk: Buffer): number => chunks.push(chunk);

    const settle = (code: number | null): void => {
      const output = Buffer.concat(chunks).toString('utf8');
      const outcome: ChildOutcome = { code, output };

      resolve(outcome);
    };

    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    child.on('error', reject);
    child.on('close', settle);
  });
};

const readTestFiles = async (packageDir: string, reportPath: string): Promise<string[]> => {
  const hasReport = existsSync(reportPath);

  if (!hasReport) return [];

  const text = await readFile(reportPath, 'utf8');
  const report = reportSchema.parse(JSON.parse(text));

  return report.testResults.map(({ name }): string => relative(packageDir, name).replaceAll('\\', '/'));
};

describe('FEATURE: run vitest', (): void => {
  let fixture: FixtureCopy;
  let packageDir: string;

  const runChild = async (taskPath: string, input: Partial<VitestRunInput> = {}): Promise<ChildRun> => {
    const paths = await resetSlugDir(packageDir, toAtomSlug(taskPath), 'blob.json');
    const defaults: VitestRunInput = {
      addReporters: [],
      configFile: 'vitest.config.ts',
      failOnFlaky: false,
      paths,
      runnerArgs: [],
      taskPath
    };
    const outcome = await spawnChild(packageDir, { ...defaults, ...input });
    const testFiles = await readTestFiles(packageDir, paths.json);
    const run: ChildRun = { ...outcome, paths, testFiles };

    return run;
  };

  beforeAll(async (): Promise<void> => {
    fixture = await copyFixture('vitest-run');
    packageDir = join(fixture.directory, 'apps/unit');
  });

  afterAll(async (): Promise<void> => {
    await fixture.dispose();
  });

  describe('GIVEN a package with two projects', (): void => {
    it.each(EXIT_CODE_ROWS)(
      'WHEN $row THEN the exit code is $code',
      async ({ args, code, failOnFlaky, file, says }): Promise<void> => {
        for (const runnerArgs of args) {
          const run = await runChild(file, { failOnFlaky, runnerArgs });

          expect(run.code, run.output).toBe(code);
          expect(run.output).toContain(says);
        }
      },
      RUN_TIMEOUT_MS
    );

    it(
      'WHEN --project leaves the file out THEN merge-reports still gets a blob',
      async (): Promise<void> => {
        const run = await runChild('src/pass.spec.ts', { runnerArgs: ['--project', 'two'] });

        expect(existsSync(run.paths.blob)).toBe(true);
      },
      RUN_TIMEOUT_MS
    );

    it(
      'WHEN --project names no project THEN the error of vitest comes through',
      async (): Promise<void> => {
        const run = await runChild('src/pass.spec.ts', { runnerArgs: ['--project', 'nope'] });

        expect(run.code).toBe(1);
        expect(run.output).toContain('No projects were found');
      },
      RUN_TIMEOUT_MS
    );
  });

  describe('GIVEN a second file whose path ends the same', (): void => {
    it(
      'WHEN one of them runs THEN the other does not',
      async (): Promise<void> => {
        const run = await runChild('src/pass.spec.ts');

        expect(run.testFiles).toStrictEqual(['src/pass.spec.ts']);
      },
      RUN_TIMEOUT_MS
    );
  });

  describe('GIVEN a path with spaces and non-ASCII letters', (): void => {
    beforeAll(async (): Promise<void> => {
      // Written here, so git never has to store the name.
      await mkdir(join(packageDir, 'src/mit leer'));
      await writeFile(join(packageDir, ODD_FILE), PASSING_SPEC);
    });

    it(
      'WHEN it runs THEN exactly that file runs',
      async (): Promise<void> => {
        const run = await runChild(ODD_FILE);

        expect(run.code, run.output).toBe(0);
        expect(run.testFiles).toStrictEqual([ODD_FILE]);
      },
      RUN_TIMEOUT_MS
    );
  });

  describe('GIVEN a globalSetup that leaves a timer open', (): void => {
    it(
      'WHEN a file runs THEN the run still ends',
      async (): Promise<void> => {
        const run = await runChild('src/pass.spec.ts', { configFile: 'handle.config.ts' });

        expect(run.code, run.output).toBe(0);
      },
      RUN_TIMEOUT_MS
    );
  });

  describe('GIVEN a globalSetup with a teardown and a reporter that throws', (): void => {
    it(
      'WHEN a file runs THEN it fails with the stack, and the teardown still runs',
      async (): Promise<void> => {
        const run = await runChild('src/pass.spec.ts', { configFile: 'throwing-reporter.config.ts' });

        expect(run.code, run.output).toBe(1);
        expect(run.output).toMatch(/boom reporter[\s\S]*throwing-reporter\.config\.ts/);
        expect(run.output).toContain('TEARDOWN');
      },
      RUN_TIMEOUT_MS
    );
  });

  describe('GIVEN a spec that is also a typecheck file', (): void => {
    it(
      'WHEN it runs THEN it runs once, as a test',
      async (): Promise<void> => {
        const run = await runChild('src/pass.spec.ts', { configFile: 'typecheck.config.ts' });

        expect(run.code, run.output).toBe(0);
        expect(run.testFiles).toStrictEqual(['src/pass.spec.ts']);
      },
      RUN_TIMEOUT_MS
    );
  });

  describe('GIVEN a config with its own report paths', (): void => {
    describe('WHEN a file runs with an added reporter', (): void => {
      let run: ChildRun;

      beforeAll(async (): Promise<void> => {
        run = await runChild('src/pass.spec.ts', { addReporters: ['./extra-reporter.ts'] });
      }, RUN_TIMEOUT_MS);

      it('THEN all reports are in the slug dir', async (): Promise<void> => {
        const reports = await readdir(run.paths.dir);

        expect(reports.sort()).toStrictEqual(['blob.json', 'junit.xml', 'report.json']);
      });

      it('THEN nothing is written to the paths of the config, coverage included', (): void => {
        const strays = CONFIG_PATHS.filter((name): boolean => existsSync(join(packageDir, name)));

        expect(strays).toStrictEqual([]);
      });

      it('THEN the configured reporter still prints', (): void => {
        expect(run.output).toContain('Test Files');
      });

      it('THEN the added reporter comes from the package dir, not from the same path one folder up', (): void => {
        expect(run.output).toContain('EXTRA');
        expect(run.output).not.toContain('WRONG REPORTER');
      });
    });
  });
});
