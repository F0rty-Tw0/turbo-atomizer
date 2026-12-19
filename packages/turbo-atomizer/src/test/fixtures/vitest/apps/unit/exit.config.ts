import { writeSync } from 'node:fs';

writeSync(2, 'bye config\n');
process.exit(0);
