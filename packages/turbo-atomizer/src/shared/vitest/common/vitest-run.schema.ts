import { z } from 'zod';

import type { VitestRunInput } from './vitest-run.type.ts';

const reportPathsSchema = z.object({
  blob: z.string(),
  html: z.string(),
  json: z.string(),
  junit: z.string()
});

export const vitestRunInputSchema: z.ZodType<VitestRunInput> = z.object({
  addReporters: z.array(z.string()),
  configFile: z.string(),
  failOnFlaky: z.boolean(),
  paths: reportPathsSchema,
  runnerArgs: z.array(z.string()),
  taskPath: z.string()
});
