import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { fixtureDirectory } from '../../../test/utils/fixture-copy.spec.util.ts';
import type { SpecFile, SpecListing } from '../../playwright/common/spec-listing.type.ts';
import { RunnerListException } from '../../runner/common/runner-list.exception.ts';
import { METADATA_ONLY } from '../../runner/common/runner.const.ts';
import type { DescribeOptions } from '../../runner/common/runner.type.ts';
import { RUNNER_ENTRIES_STUB } from '../../runner/test/stubs/runner.stub.ts';
import { VitestListException } from '../common/vitest-list.exception.ts';
import { listVitestSpecs } from './vitest-list.process.ts';

type NamedFile = [string, string[]];

const LIST_TIMEOUT_MS = 60_000;
const ALL: DescribeOptions = { captureServerEnv: false, listSpecs: true };
/** What the outer vitest run sets in this process, and a user's shell does not. */
const VITEST_ENV_NAMES = ['NODE_ENV', 'TEST', 'TURBO_ATOMIZER', 'VITEST'];
const entry = RUNNER_ENTRIES_STUB.vitestList;
const packageDir = join(fixtureDirectory('vitest'), 'apps/unit');

const toNamedFile = (file: SpecFile): NamedFile => {
  const path = relative(packageDir, file.absPath).replaceAll('\\', '/');

  return [path, file.projects];
};

const namesOf = (listing: SpecListing): NamedFile[] => listing.files.map(toNamedFile);

describe('FEATURE: vitest list process', (): void => {
  describe('GIVEN a config with two projects that share a file', (): void => {
    describe('WHEN its specs are listed', (): void => {
      let listing: SpecListing;

      beforeAll(async (): Promise<void> => {
        listing = await listVitestSpecs(entry, packageDir, 'vitest.config.ts', ALL);
      }, LIST_TIMEOUT_MS);

      it('THEN the shared file is listed once with both names, and files are sorted by path', (): void => {
        expect(namesOf(listing)).toStrictEqual([
          ['src/both.spec.ts', ['one', 'two']],
          ['src/nested/deep.spec.ts', ['one']],
          ['src/pass.spec.ts', ['one']]
        ]);
      });

      it('THEN the facts are the defaults', (): void => {
        const reporters: unknown = expect.any(Array);

        expect(listing.metadata).toStrictEqual({
          coverageEnabled: false,
          reporters,
          setupProjects: [],
          snapshotDirs: [null],
          snapshotPathTemplates: [null],
          version: 1,
          webServers: []
        });
      });

      it('THEN rootDir is the package dir', (): void => {
        expect(relative(packageDir, listing.rootDir)).toBe('');
      });
    });
  });

  describe('GIVEN a config that prints to stdout and leaves a timer running', (): void => {
    it(
      'WHEN its specs are listed THEN all files are returned',
      async (): Promise<void> => {
        const listing = await listVitestSpecs(entry, packageDir, 'print.config.ts', ALL);

        expect(namesOf(listing)).toHaveLength(3);
      },
      LIST_TIMEOUT_MS
    );
  });

  describe('GIVEN a config that throws', (): void => {
    it(
      'WHEN its specs are listed THEN the error names the config file and keeps the cause',
      async (): Promise<void> => {
        const listing = listVitestSpecs(entry, packageDir, 'throw.config.ts', ALL);

        await expect(listing).rejects.toBeInstanceOf(RunnerListException);
        await expect(listing).rejects.toThrow(/throw\.config\.ts[\s\S]*boom config/);
        await expect(listing).rejects.toHaveProperty('stderrTail', expect.stringContaining('boom config'));
      },
      LIST_TIMEOUT_MS
    );
  });

  describe('GIVEN a config that ends the process with code 0', (): void => {
    it(
      'WHEN its specs are listed THEN the error names the config file and keeps the stderr tail',
      async (): Promise<void> => {
        const listing = listVitestSpecs(entry, packageDir, 'exit.config.ts', ALL);

        await expect(listing).rejects.toBeInstanceOf(VitestListException);
        await expect(listing).rejects.toThrow(/exit\.config\.ts[\s\S]*no result/);
        await expect(listing).rejects.toHaveProperty('stderrTail', expect.stringContaining('bye config'));
      },
      LIST_TIMEOUT_MS
    );
  });

  describe('GIVEN a config with servers, own snapshot paths, coverage and typecheck', (): void => {
    describe('WHEN specs, facts and the server env are asked for', (): void => {
      let listing: SpecListing;

      beforeAll(async (): Promise<void> => {
        for (const name of VITEST_ENV_NAMES) vi.stubEnv(name, undefined);

        listing = await listVitestSpecs(entry, packageDir, 'facts.config.ts', { captureServerEnv: true, listSpecs: true });
        vi.unstubAllEnvs();
      }, LIST_TIMEOUT_MS);

      it('THEN the typecheck file is left out and the unnamed project is kept', (): void => {
        expect(namesOf(listing)).toStrictEqual([['src/pass.spec.ts', ['']]]);
      });

      it('THEN the facts say so', (): void => {
        const webServers = [{ command: 'serve', url: 'http://localhost:1' }];

        expect(listing.metadata).toMatchObject({
          coverageEnabled: true,
          reporters: [
            ['dot', {}],
            ['SlowReporter', {}]
          ],
          snapshotPathTemplates: ['resolveSnapshotPath'],
          webServers
        });
      });

      it('THEN the server env holds what the config and vitest set', (): void => {
        expect(listing.metadata).toHaveProperty('serverEnv.FROM_CONFIG', 'yes');
        expect(listing.metadata).toHaveProperty('serverEnv.NODE_ENV', 'test');
        expect(listing.metadata).toHaveProperty('serverEnv.VITEST', 'true');
      });

      it('THEN the child has the vitest env, though its parent has none of it', (): void => {
        expect(listing.metadata).toHaveProperty('serverEnv.NODE_ENV', 'test');
        expect(listing.metadata).toHaveProperty('serverEnv.TEST', 'true');
        expect(listing.metadata).toHaveProperty('serverEnv.TURBO_ATOMIZER', '1');
        expect(listing.metadata).toHaveProperty('serverEnv.VITEST', 'true');
      });
    });

    describe('WHEN only the facts are asked for', (): void => {
      let listing: SpecListing;
      let tempDir: string;

      beforeAll(async (): Promise<void> => {
        tempDir = await mkdtemp(join(tmpdir(), 'atomizer-vitest-list-'));
        vi.stubEnv('TMPDIR', tempDir);
        vi.stubEnv('TMP', tempDir);
        vi.stubEnv('TEMP', tempDir);
        listing = await listVitestSpecs(entry, packageDir, 'facts.config.ts', METADATA_ONLY);
        vi.unstubAllEnvs();
      }, LIST_TIMEOUT_MS);

      afterAll(async (): Promise<void> => {
        await rm(tempDir, { force: true, recursive: true });
      });

      it('THEN no file and no server env comes back', (): void => {
        expect(listing.files).toStrictEqual([]);
        expect(listing.metadata).not.toHaveProperty('serverEnv');
      });

      it('THEN no temp result file is left behind', async (): Promise<void> => {
        const entries = await readdir(tempDir);
        const leftovers = entries.filter((name): boolean => name.startsWith('turbo-atomizer-'));

        expect(leftovers).toStrictEqual([]);
      });
    });
  });

  describe('GIVEN a config with a malformed provided value', (): void => {
    it(
      'WHEN it is described THEN the error names the config file and webServers',
      async (): Promise<void> => {
        const listing = listVitestSpecs(entry, packageDir, 'bad-provide.config.ts', METADATA_ONLY);

        await expect(listing).rejects.toThrow(/bad-provide\.config\.ts[\s\S]*webServers/);
      },
      LIST_TIMEOUT_MS
    );
  });
});
