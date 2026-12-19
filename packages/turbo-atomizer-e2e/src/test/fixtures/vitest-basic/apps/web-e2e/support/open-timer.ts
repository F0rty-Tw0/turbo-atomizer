import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const LOG_DIR = join(import.meta.dirname, '..', '..', '..', '.atomizer');

const TICK_MS = 60_000;

/** A global setup with a common mistake: its timer is never cleared, so the process does not end by itself. */
export default (): void => {
  mkdirSync(LOG_DIR, { recursive: true });
  appendFileSync(join(LOG_DIR, 'setups.log'), `${process.pid}\n`);
  setInterval((): void => undefined, TICK_MS);
};
