import { join, resolve } from 'node:path';

import type { BuildPackageContext } from './common/build-package.type.ts';
import { PUBLIC_PACKAGES } from './common/public-packages.const.ts';
import { readJson } from './read-json.ts';
import { isPackageManifest } from './utils/package-manifest.util.ts';

const workspaceRoot = resolve(import.meta.dirname, '../..');

export const buildPackageContext = (projectRoot: string, outDir: string): BuildPackageContext => {
  const packageRoot = resolve(workspaceRoot, projectRoot);
  const manifest = readJson(join(packageRoot, 'package.json'));

  if (!isPackageManifest(manifest)) throw new Error(`Not a package manifest: ${projectRoot}/package.json`);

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
