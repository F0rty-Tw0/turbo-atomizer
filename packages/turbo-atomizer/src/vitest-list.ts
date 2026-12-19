import { writeFile } from 'node:fs/promises';

import { errorMessageOf } from './shared/atomizer/utils/error-message.util.ts';
import { vitestListInputSchema } from './shared/vitest/common/vitest-list.schema.ts';
import { describeVitest } from './shared/vitest/domain-logic/describe-vitest.ts';

/*
 * The child process that lists a package's vitest spec files and config facts. Internal; `listVitestSpecs` spawns it in the
 * test package. It always exits explicitly, because the user's config can leave a timer or a socket open.
 */
try {
  const rawInput: unknown = JSON.parse(process.argv[2] ?? '');
  const input = vitestListInputSchema.parse(rawInput);
  const listing = await describeVitest(process.cwd(), input.configFile, input);

  await writeFile(input.resultFile, JSON.stringify(listing));
  process.exit(0);
} catch (error) {
  process.stderr.write(`${errorMessageOf(error)}\n`, (): void => process.exit(1));
}
