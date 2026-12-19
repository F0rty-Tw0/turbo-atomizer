import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { createVitestRunner } from './vitest-runner.ts';
import { ATOMIZER_METADATA_STUB } from '../../../sync/test/stubs/atomizer-metadata.stub.ts';
import { fixtureDirectory } from '../../../test/utils/fixture-copy.spec.util.ts';
import { mergeVitestReports } from '../../vitest/data-access/vitest-merge.process.ts';
import { METADATA_ONLY } from '../common/runner.const.ts';
import type { MergeInput } from '../common/runner.type.ts';
import { RUNNER_ENTRIES_STUB } from '../test/stubs/runner.stub.ts';

vi.mock(import('../../vitest/data-access/vitest-merge.process.ts'), { spy: true });

const LIST_TIMEOUT_MS = 60_000;
const CONFIG_FILE = 'vitest.config.ts';

describe('FEATURE: vitest runner', (): void => {
  const runner = createVitestRunner(RUNNER_ENTRIES_STUB);
  const packageDir = join(fixtureDirectory('vitest'), 'apps/unit');

  describe('GIVEN the runner traits', (): void => {
    it('WHEN they are read THEN they name vitest, its config field, its blob and the flag that ends the command', (): void => {
      expect(runner).toMatchObject({
        blobFile: 'blob.json',
        closingFlags: ['--atomizer-runner=vitest'],
        configField: 'vitestConfig',
        name: 'vitest',
        packageName: 'vitest',
        snapshotGlobs: ['**/__snapshots__/**/*.snap']
      });
    });

    it('WHEN its config files are read THEN they are every vitest name, then every vite name, with .ts first', (): void => {
      expect(runner.configFiles).toStrictEqual([
        'vitest.config.ts',
        'vitest.config.mts',
        'vitest.config.cts',
        'vitest.config.js',
        'vitest.config.mjs',
        'vitest.config.cjs',
        'vite.config.ts',
        'vite.config.mts',
        'vite.config.cts',
        'vite.config.js',
        'vite.config.mjs',
        'vite.config.cjs'
      ]);
    });

    it('WHEN the command flags are built THEN there are none', (): void => {
      const flags = runner.commandFlags(ATOMIZER_METADATA_STUB);

      expect(flags).toStrictEqual([]);
    });

    it('WHEN the carrier snapshot input of a nested spec is built THEN it is its file in __snapshots__', (): void => {
      const input = runner.carrierSnapshotInput('src/a.spec.ts');

      expect(input).toBe('src/__snapshots__/a.spec.ts.snap');
    });

    it('WHEN the carrier snapshot input of a spec in the package root is built THEN it has no leading dot', (): void => {
      const input = runner.carrierSnapshotInput('a.spec.ts');

      expect(input).toBe('__snapshots__/a.spec.ts.snap');
    });

    it('WHEN a spec path is turned into a list line THEN it is relative to the package, not to the root dir', (): void => {
      const line = runner.toListLine(join(packageDir, 'src/a.spec.ts'), '/elsewhere', packageDir);

      expect(line).toBe('src/a.spec.ts');
    });

    it('WHEN a list line Playwright would misparse is validated THEN it is accepted', (): void => {
      const error = runner.validateListLine('src/a›b.spec.ts');

      expect(error).toBeUndefined();
    });
  });

  describe('GIVEN the vitest fixture', (): void => {
    it('WHEN the version is read THEN it is the installed one', (): void => {
      const version = runner.version(packageDir);

      expect(version).toBe('5.1.2');
    });

    it(
      'WHEN it is described without specs THEN only the metadata is returned',
      async (): Promise<void> => {
        const facts = await runner.describe(packageDir, CONFIG_FILE, METADATA_ONLY);

        expect(facts.files).toStrictEqual([]);
        expect(facts.metadata).toBeDefined();
      },
      LIST_TIMEOUT_MS
    );

    it('WHEN its reports are merged THEN the merge script gets the input and its exit code is returned', async (): Promise<void> => {
      const input: MergeInput = {
        blobDir: join(packageDir, 'blobs'),
        configFile: CONFIG_FILE,
        metadata: ATOMIZER_METADATA_STUB,
        packageDir,
        rootDir: packageDir
      };

      vi.mocked(mergeVitestReports).mockResolvedValueOnce(3);

      const exitCode = await runner.mergeReports(input);

      expect(exitCode).toBe(3);
      expect(mergeVitestReports).toHaveBeenCalledExactlyOnceWith(RUNNER_ENTRIES_STUB.vitestMerge, input);
    });
  });
});
