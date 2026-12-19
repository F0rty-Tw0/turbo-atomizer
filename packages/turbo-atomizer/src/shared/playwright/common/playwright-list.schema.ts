import { z } from 'zod';

import type { ListedSuite, PlaywrightListReport } from './spec-listing.type.ts';
import { atomizerMetadataSchema } from '../../atomizer/common/atomizer-metadata.schema.ts';

const listedTestSchema = z.object({ projectName: z.string() });

const listedSpecSchema = z.object({ tests: z.array(listedTestSchema) });

const listedSuiteSchema: z.ZodType<ListedSuite> = z.lazy(() => {
  return z.object({
    file: z.string(),
    specs: z.array(listedSpecSchema),
    suites: z.array(listedSuiteSchema).optional()
  });
});

const listedConfigMetadataSchema = z.object({ 'turbo-atomizer': atomizerMetadataSchema.optional() });

const listedConfigSchema = z.object({
  metadata: listedConfigMetadataSchema,
  rootDir: z.string()
});

export const playwrightListReportSchema: z.ZodType<PlaywrightListReport> = z.object({
  config: listedConfigSchema,
  suites: z.array(listedSuiteSchema)
});
