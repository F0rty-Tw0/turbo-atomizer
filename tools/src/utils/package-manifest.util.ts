import type { PackageManifest } from '../common/build-package.type.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

export const isPackageManifest = (value: unknown): value is PackageManifest => {
  if (!isRecord(value)) return false;

  const hasName = typeof value['name'] === 'string';
  const hasVersion = typeof value['version'] === 'string';

  return hasName && hasVersion;
};
