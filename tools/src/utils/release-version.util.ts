import type { ReleaseBump } from '../common/release.type.ts';

const RELEASE_VERSION = /^\d+\.\d+\.\d+$/;

const RELEASE_TAG = /^v\d+\.\d+\.\d+$/;

const versionParts = (version: string): number[] => version.split('.').map(Number);

const isReleaseTag = (tag: string): boolean => RELEASE_TAG.test(tag);

const compareTags = (left: string, right: string): number => {
  const [leftMajor = 0, leftMinor = 0, leftPatch = 0] = versionParts(left.slice(1));
  const [rightMajor = 0, rightMinor = 0, rightPatch = 0] = versionParts(right.slice(1));

  return leftMajor - rightMajor || leftMinor - rightMinor || leftPatch - rightPatch;
};

export const readReleaseVersion = (version: string): string => {
  const isReleaseVersion = RELEASE_VERSION.test(version);

  if (!isReleaseVersion) throw new Error(`Release version must be X.Y.Z, got "${version}".`);

  return version;
};

export const bumpVersion = (version: string, bump: ReleaseBump): string => {
  const [major = 0, minor = 0, patch = 0] = versionParts(version);

  switch (bump) {
    case 'major':
      return `${major + 1}.0.0`;
    case 'minor':
      return `${major}.${minor + 1}.0`;
    case 'patch':
      return `${major}.${minor}.${patch + 1}`;
  }
};

export const latestReleaseTag = (tags: string[]): string | null => {
  const releaseTags = tags.filter(isReleaseTag);
  const sortedTags = releaseTags.toSorted(compareTags);

  return sortedTags.at(-1) ?? null;
};
