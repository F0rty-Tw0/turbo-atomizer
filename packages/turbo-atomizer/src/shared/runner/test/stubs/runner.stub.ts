import { join } from 'node:path';

import type { Runner, RunnerEntries } from '../../common/runner.type.ts';
import { createPlaywrightRunner } from '../../domain-logic/playwright-runner.ts';
import { createVitestRunner } from '../../domain-logic/vitest-runner.ts';
import { runnerEntriesOf } from '../../utils/runner-entries.util.ts';

const SOURCE_DIR = join(import.meta.dirname, '../../../..');

export const RUNNER_ENTRIES_STUB: RunnerEntries = runnerEntriesOf(SOURCE_DIR, 'ts');

export const PLAYWRIGHT_RUNNER_STUB: Runner = createPlaywrightRunner(RUNNER_ENTRIES_STUB);

export const VITEST_RUNNER_STUB: Runner = createVitestRunner(RUNNER_ENTRIES_STUB);
