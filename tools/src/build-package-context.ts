import { join, resolve } from 'node:path';

import type { BuildPackageContext, PackageManifest } from './common/build-package.type.ts';
import { PUBLIC_PACKAGES } from './common/public-packages.const.ts';
import { readJson } from './common/read-json.util.ts';

const workspaceRoot = resolve(import.meta.dirname, '../..');

export const buildPackageContext = (projectRoot: string, outDir: string): BuildPackageContext => {
  const packageRoot = resolve(workspaceRoot, projectRoot);
  const manifest = readJson<PackageManifest>(join(packageRoot, 'package.json'));
  const isReleased = PUBLIC_PACKAGES.includes(manifest.name);

  if (manifest.private || !isReleased) throw new Error(`Not a public release project: ${projectRoot}`);

  const context: BuildPackageContext = {
    manifest,
    outputRoot: resolve(workspaceRoot, outDir),
    packageRoot,
    workspaceRoot
  };

  return context;
};
