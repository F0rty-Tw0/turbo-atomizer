import { z } from 'zod';

import { DEFAULT_DEPENDS_ON, DEFAULT_SERVER_IDLE_MS, DEFAULT_SPEC_GLOBS, DEFAULT_TASK } from '../../atomizer/common/atomizer.const.ts';
import { runnerNameSchema } from '../../runner/common/runner-name.schema.ts';
import type { ParsedAtomizerConfig } from './atomizer-config.type.ts';

const stringList = z.array(z.string().min(1));

const TASK_NAME = /^[A-Za-z0-9_][A-Za-z0-9_.:-]*$/;
const TASK_NAME_MESSAGE =
  'Task name must start with a letter, digit or "_" and hold only letters, digits, "_", ".", ":" or "-"; turbo reads "#" as package#task and "^" as a dependency marker.';

const SNAPSHOT_GLOBS_DESCRIPTION =
  'Snapshot files excluded from task inputs. Default: ["**/*-snapshots/**"] for playwright, ["**/__snapshots__/**/*.snap"] for vitest.';

const uncachedSchema = z.object({
  commitEnv: z.string().min(1).exactOptional().describe('Env var, such as a commit SHA; live specs are cached per value.'),
  patterns: stringList.default([]).describe('Globs, from the test package, of specs that always run unless commitEnv is set.')
});

const serverSchema = z.object({
  idleMs: z.number().int().nonnegative().default(DEFAULT_SERVER_IDLE_MS).describe('Milliseconds an unused server stays up.')
});

/** The config in `turbo-atomizer.json` or the `package.json` key. The build writes it, descriptions included, to `schema.json`. */
export const atomizerConfigSchema = z.object({
  dependsOn: stringList.default(DEFAULT_DEPENDS_ON).describe('turbo dependencies of every file task.'),
  env: stringList.default([]).describe('Env vars in the cache key. Use passThroughEnv for secrets.'),
  extraInputs: stringList.default([]).describe('Extra turbo input globs. Use $TURBO_ROOT$/ for files outside the package.'),
  failOnFlaky: z.boolean().default(false).describe('Fail a test that passes on retry, so it is not cached.'),
  generatedPackage: z.string().min(1).exactOptional().describe('Generated package path, from the workspace root.'),
  passThroughEnv: stringList.default([]).describe('Env vars the tests need that stay out of the cache key.'),
  playwrightConfig: z.string().min(1).exactOptional().describe('Playwright config file in the test package root.'),
  runner: runnerNameSchema.describe('Test tool that runs the spec files.'),
  server: serverSchema.default({ idleMs: DEFAULT_SERVER_IDLE_MS }).describe('Shared web server settings.'),
  snapshotGlobs: stringList.exactOptional().describe(SNAPSHOT_GLOBS_DESCRIPTION),
  specGlobs: stringList.default(DEFAULT_SPEC_GLOBS).describe('Spec files excluded from task inputs.'),
  task: z.string().regex(TASK_NAME, TASK_NAME_MESSAGE).default(DEFAULT_TASK).describe('Umbrella task name and task-name prefix.'),
  uncached: uncachedSchema.default({ patterns: [] }).describe('Specs that talk to a live backend.'),
  vitestConfig: z.string().min(1).exactOptional().describe('vitest or Vite config file in the test package root.')
}) satisfies z.ZodType<ParsedAtomizerConfig>;
