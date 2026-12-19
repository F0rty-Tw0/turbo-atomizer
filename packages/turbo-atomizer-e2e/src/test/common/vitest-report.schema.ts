import { z } from 'zod';

const assertionSchema = z.object({ fullName: z.string() });

const testFileSchema = z.object({ assertionResults: z.array(assertionSchema), name: z.string() });

/** A vitest JSON report; only the fields the e2e reads. `name` is the absolute path of the spec file. */
export const vitestJsonReportSchema = z.object({ testResults: z.array(testFileSchema) });
