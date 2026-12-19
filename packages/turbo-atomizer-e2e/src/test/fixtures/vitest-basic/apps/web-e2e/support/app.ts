import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import { inject } from 'vitest';

declare module 'vitest' {
  interface ProvidedContext {
    readonly appUrl: string;
  }
}

const HOLDS_LOG = join(import.meta.dirname, '..', '..', '..', '.atomizer', 'holds.log');

// ATOMIZER_E2E_HANG holds every test open this long, so a signal reaches vitest while a test runs
const HANG_MS = 120_000;

const HEADING = /<h1>(.*?)<\/h1>/;

/** The text of the page's `h1`, from the running app. */
export const heading = async (): Promise<string> => {
  if (process.env['ATOMIZER_E2E_HANG'] !== undefined) {
    // The web server made the folder when it started
    appendFileSync(HOLDS_LOG, `${process.pid}\n`);
    await sleep(HANG_MS);
  }

  const response = await fetch(inject('appUrl'));
  const page = await response.text();

  return HEADING.exec(page)?.[1] ?? '';
};
