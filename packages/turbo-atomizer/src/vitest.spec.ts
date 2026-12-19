import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { freePort } from './server/test/utils/static-server.spec.util.ts';
import { killSupervisor, startedPids } from './server/test/utils/supervisor-cleanup.spec.util.ts';
import { METADATA_ONLY } from './shared/runner/common/runner.const.ts';
import { RUNNER_ENTRIES_STUB } from './shared/runner/test/stubs/runner.stub.ts';
import { listVitestSpecs } from './shared/vitest/data-access/vitest-list.process.ts';
import type { FixtureCopy } from './test/common/fixture-copy.type.ts';
import { copyFixture } from './test/utils/fixture-copy.spec.util.ts';
import { startVitest } from './test/utils/vitest-run.spec.util.ts';

const RUN_TIMEOUT_MS = 60_000;
const CONFIG_FILE = 'vitest.config.ts';
const SPEC_FILE = 'src/server.spec.ts';

describe('FEATURE: withAtomizer for vitest', { timeout: RUN_TIMEOUT_MS }, (): void => {
  let copy: FixtureCopy;
  let port = '';

  beforeEach(async (): Promise<void> => {
    copy = await copyFixture('vitest-server-config');
    port = String(await freePort());

    await mkdir(join(copy.directory, '.atomizer'));
  });

  afterEach(async (): Promise<void> => {
    vi.unstubAllEnvs();
    await killSupervisor(copy.directory);
    await copy.dispose();
  });

  describe.each(['object', 'promise', 'function', 'async-function'])('GIVEN a config exported as %s', (form): void => {
    it('WHEN its facts are read THEN they have the web server', async (): Promise<void> => {
      vi.stubEnv('ATOMIZER_FIXTURE_FORM', form);
      vi.stubEnv('ATOMIZER_FIXTURE_PORT', port);

      const listing = await listVitestSpecs(RUNNER_ENTRIES_STUB.vitestList, copy.directory, CONFIG_FILE, METADATA_ONLY);
      const urls = listing.metadata?.webServers.map((server): string | undefined => server.url);

      expect(urls).toStrictEqual([`http://127.0.0.1:${port}/index.html`]);
    });

    it('WHEN vitest runs on its own THEN it passes and one server was started', async (): Promise<void> => {
      const run = startVitest(copy.directory, ['run', SPEC_FILE], {
        ['ATOMIZER_FIXTURE_FORM']: form,
        ['ATOMIZER_FIXTURE_PORT']: port
      });
      const { code, output } = await run.finished;
      const pids = await startedPids(copy.directory);

      expect(code, output).toBe(0);
      expect(pids).toHaveLength(1);
    });
  });

  describe('GIVEN a config with two projects that extend the root', (): void => {
    it('WHEN vitest runs on its own THEN it passes and one server was started for both', async (): Promise<void> => {
      const run = startVitest(copy.directory, ['run', SPEC_FILE], {
        ['ATOMIZER_FIXTURE_FORM']: 'projects',
        ['ATOMIZER_FIXTURE_PORT']: port
      });
      const { code, output } = await run.finished;
      const pids = await startedPids(copy.directory);

      expect(code, output).toBe(0);
      expect(pids).toHaveLength(1);
    });
  });
});
