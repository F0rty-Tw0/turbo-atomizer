import { errorMessageOf } from './shared/atomizer/utils/error-message.util.ts';
import { vitestRunInputSchema } from './shared/vitest/common/vitest-run.schema.ts';
import { runVitest } from './shared/vitest/domain-logic/run-vitest.ts';

/*
 * The child process that runs one vitest spec file. Internal; `runVitestFile` spawns it in the test package. A failed
 * test only sets `process.exitCode`; the catch is for a run that could not start, such as an unknown `--project`.
 */
try {
  const rawInput: unknown = JSON.parse(process.argv[2] ?? '');
  const input = vitestRunInputSchema.parse(rawInput);

  await runVitest(process.cwd(), input);
} catch (error) {
  process.stderr.write(`${errorMessageOf(error)}\n`, (): void => process.exit(1));
}
