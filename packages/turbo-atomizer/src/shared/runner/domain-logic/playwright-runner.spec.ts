import { join } from 'node:path';

import { afterAll, assert, beforeAll, describe, expect, it } from 'vitest';

import { ATOMIZER_METADATA_STUB } from '../../../sync/test/stubs/atomizer-metadata.stub.ts';
import type { FixtureCopy } from '../../../test/common/fixture-copy.type.ts';
import { copyFixture } from '../../../test/utils/fixture-copy.spec.util.ts';
import type { AtomizerMetadata } from '../../atomizer/common/atomizer.type.ts';
import { METADATA_ONLY } from '../common/runner.const.ts';
import type { DescribeOptions } from '../common/runner.type.ts';
import { RUNNER_ENTRIES_STUB } from '../test/stubs/runner.stub.ts';
import { createPlaywrightRunner } from './playwright-runner.ts';

const LIST_TIMEOUT_MS = 60_000;
const CONFIG_FILE = 'playwright.config.ts';

describe('FEATURE: Playwright runner', (): void => {
  const runner = createPlaywrightRunner(RUNNER_ENTRIES_STUB);

  describe('GIVEN the runner traits', (): void => {
    it('WHEN they are read THEN they name Playwright, its config field and its output files', (): void => {
      expect(runner).toMatchObject({
        blobFile: 'blob.zip',
        closingFlags: [],
        configField: 'playwrightConfig',
        name: 'playwright',
        packageName: '@playwright/test',
        snapshotGlobs: ['**/*-snapshots/**']
      });
    });

    it('WHEN the carrier snapshot input is built THEN it is the snapshot folder next to the spec', (): void => {
      const input = runner.carrierSnapshotInput('tests/a.spec.ts');

      expect(input).toBe('tests/a.spec.ts-snapshots/**');
    });

    it('WHEN a spec path is turned into a list line THEN it is relative to the root dir', (): void => {
      const line = runner.toListLine('/repo/e2e/tests/a.spec.ts', '/repo/e2e/tests', '/repo/e2e');

      expect(line).toBe('a.spec.ts');
    });

    it('WHEN a version below the minimum is checked THEN a @playwright/test error is returned', (): void => {
      const findings = runner.checkVersion('1.55.0');

      expect(findings).toMatchObject([{ level: 'error', peer: '@playwright/test' }]);
    });
  });

  describe('GIVEN metadata without a blob reporter', (): void => {
    it('WHEN the command flags are built THEN the blob exec flag is added', (): void => {
      const flags = runner.commandFlags(ATOMIZER_METADATA_STUB);

      expect(flags).toStrictEqual(['--atomizer-blob']);
    });

    it('WHEN the metadata is checked THEN there is no finding', (): void => {
      const findings = runner.checkMetadata(ATOMIZER_METADATA_STUB);

      expect(findings).toStrictEqual([]);
    });
  });

  describe('GIVEN metadata with a blob reporter', (): void => {
    it('WHEN the command flags are built THEN there are none', (): void => {
      const metadata: AtomizerMetadata = { ...ATOMIZER_METADATA_STUB, reporters: [['blob', {}]] };

      const flags = runner.commandFlags(metadata);

      expect(flags).toStrictEqual([]);
    });
  });

  describe('GIVEN a config that reports no metadata', (): void => {
    it('WHEN the metadata is checked THEN the missing helper is an error', (): void => {
      const findings = runner.checkMetadata(undefined);

      expect(findings).toMatchObject([{ level: 'error', code: 'helper-missing' }]);
    });
  });

  describe('GIVEN a copy of the basic fixture', (): void => {
    let copy: FixtureCopy;
    let packageDir: string;

    beforeAll(async (): Promise<void> => {
      copy = await copyFixture('basic');
      packageDir = join(copy.directory, 'apps/e2e');
    });

    afterAll(async (): Promise<void> => {
      await copy.dispose();
    });

    it(
      'WHEN it is described without specs or server env THEN only the metadata is returned',
      async (): Promise<void> => {
        const facts = await runner.describe(packageDir, CONFIG_FILE, METADATA_ONLY);

        expect(facts.files).toStrictEqual([]);
        assert(facts.metadata, 'the config reported no metadata');
        expect(facts.metadata.serverEnv).toBeUndefined();
      },
      LIST_TIMEOUT_MS
    );

    it(
      'WHEN it is described with the server env THEN the metadata holds it',
      async (): Promise<void> => {
        const options: DescribeOptions = { ...METADATA_ONLY, captureServerEnv: true };

        const facts = await runner.describe(packageDir, CONFIG_FILE, options);

        expect(facts.metadata?.serverEnv).toBeDefined();
      },
      LIST_TIMEOUT_MS
    );

    it(
      'WHEN it is described with specs THEN the spec files are listed',
      async (): Promise<void> => {
        const options: DescribeOptions = { ...METADATA_ONLY, listSpecs: true };

        const facts = await runner.describe(packageDir, CONFIG_FILE, options);

        expect(facts.files).not.toStrictEqual([]);
      },
      LIST_TIMEOUT_MS
    );
  });
});
