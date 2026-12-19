import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { blobDir } = JSON.parse(process.argv[2]);

writeFileSync(join(blobDir, 'env.json'), JSON.stringify(process.env));
