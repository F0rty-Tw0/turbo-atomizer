import { z } from 'zod';

import { webServerFactSchema } from '../../atomizer/common/atomizer-metadata.schema.ts';
import type { VitestProvided } from './vitest-provided.type.ts';

const vitestServerFactSchema = webServerFactSchema.extend({ reuseExistingServer: z.boolean().optional() });

/** For the value under `turbo-atomizer` in `test.provide`; the other keys belong to the user. */
export const vitestProvidedSchema: z.ZodType<VitestProvided> = z.object({
  webServers: z.array(vitestServerFactSchema)
});
