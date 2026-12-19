import { z } from 'zod';

import type { VitestProvided } from './vitest-provided.type.ts';
import { webServerFactSchema } from '../../atomizer/common/atomizer-metadata.schema.ts';

const vitestServerFactSchema = webServerFactSchema.extend({ reuseExistingServer: z.boolean().optional() });

/** For the value under `turbo-atomizer` in `test.provide`; the other keys belong to the user. */
export const vitestProvidedSchema: z.ZodType<VitestProvided> = z.object({
  webServers: z.array(vitestServerFactSchema)
});
