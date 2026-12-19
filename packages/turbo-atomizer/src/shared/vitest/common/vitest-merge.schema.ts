import { z } from 'zod';

import type { VitestMergeInput } from './vitest-run.type.ts';

export const vitestMergeInputSchema: z.ZodType<VitestMergeInput> = z.object({
  blobDir: z.string(),
  configFile: z.string(),
  packageDir: z.string()
});
