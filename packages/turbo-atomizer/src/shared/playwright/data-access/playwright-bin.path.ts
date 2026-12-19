import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { z } from 'zod';

import { resolveRunnerManifest } from '../../runner/data-access/runner-manifest.path.ts';

const binManifestSchema = z.looseObject({
  bin: z.looseObject({ playwright: z.string() })
});

export const resolvePlaywrightPackageJson = (packageDir: string): string => resolveRunnerManifest('@playwright/test', packageDir);

export const resolvePlaywrightBin = (packageDir: string): string => {
  const manifestPath = resolvePlaywrightPackageJson(packageDir);
  const raw: unknown = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const manifest = binManifestSchema.parse(raw);

  return join(dirname(manifestPath), manifest.bin.playwright);
};
