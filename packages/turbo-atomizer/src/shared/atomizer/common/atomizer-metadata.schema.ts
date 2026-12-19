import { z } from 'zod';

import type { AtomizerMetadata } from './atomizer.type.ts';

const regexFactSchema = z.object({ flags: z.string(), source: z.string() });

const waitFactSchema = z.object({
  stderr: regexFactSchema.optional(),
  stdout: regexFactSchema.optional()
});

const gracefulShutdownFactSchema = z.object({
  signal: z.enum(['SIGINT', 'SIGTERM']),
  timeout: z.number()
});

/** Not typed as `z.ZodType`, so a runner can extend it. */
export const webServerFactSchema = z.object({
  command: z.string(),
  cwd: z.string().optional(),
  env: z.record(z.string(), z.string()).optional(),
  gracefulShutdown: gracefulShutdownFactSchema.optional(),
  ignoreHTTPSErrors: z.boolean().optional(),
  port: z.number().optional(),
  timeout: z.number().optional(),
  url: z.string().optional(),
  wait: waitFactSchema.optional()
});

const reporterFactSchema = z.tuple([z.string(), z.unknown()]);

export const atomizerMetadataSchema: z.ZodType<AtomizerMetadata> = z.object({
  coverageEnabled: z.boolean().exactOptional(),
  reporters: z.array(reporterFactSchema),
  serverEnv: z.record(z.string(), z.string()).exactOptional(),
  setupProjects: z.array(z.string()),
  snapshotDirs: z.array(z.string().nullable()),
  snapshotPathTemplates: z.array(z.string().nullable()),
  version: z.literal(1),
  webServers: z.array(webServerFactSchema)
});
