import { z } from 'zod';

/** A vitest blob is a JSON list that is never empty. Its items belong to vitest, so they are not checked. */
export const vitestBlobSchema = z.array(z.unknown()).nonempty();
