import { z } from 'zod';

import { atomizerMetadataSchema } from '../../atomizer/common/atomizer-metadata.schema.ts';
import type { SpecListing } from '../../playwright/common/spec-listing.type.ts';
import type { VitestListInput } from './vitest-list.type.ts';

export const vitestListInputSchema: z.ZodType<VitestListInput> = z.object({
  captureServerEnv: z.boolean(),
  configFile: z.string(),
  listSpecs: z.boolean(),
  resultFile: z.string()
});

const specFileSchema = z.object({
  absPath: z.string(),
  projects: z.array(z.string())
});

/** What the `vitest-list` child script writes to its result file. */
export const vitestListResultSchema: z.ZodType<SpecListing> = z.object({
  files: z.array(specFileSchema),
  metadata: atomizerMetadataSchema,
  rootDir: z.string()
});
