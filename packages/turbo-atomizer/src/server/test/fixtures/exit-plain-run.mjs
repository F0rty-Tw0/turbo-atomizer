import { existsSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

import { startPlainServers } from '../../domain-logic/plain-run.ts';

// Starts `facts` in the cwd, then ends this process with `process.exit()` at the moment `when` names.
const [facts, when] = process.argv.slice(2);
const starting = startPlainServers(JSON.parse(facts), process.cwd());

if (when === 'starting') {
  while (!existsSync('.atomizer/starts.log')) await sleep(20);

  process.exit(3);
}

const teardown = await starting;

if (when === 'stopping') {
  void teardown();
  await sleep(200);
}

process.exit(3);
