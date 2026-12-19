import { readFileSync } from 'node:fs';

import { z } from 'zod';

import { resolveVitestManifest } from './vitest-module.path.ts';

const versionManifestSchema = z.looseObject({ version: z.string() });

/** The version of the vitest `packageDir` resolves; throws when it has none. */
export const getVitestVersion = (packageDir: string): string => {
  const manifestPath = resolveVitestManifest(packageDir);
  const raw: unknown = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const manifest = versionManifestSchema.parse(raw);

  return manifest.version;
};
