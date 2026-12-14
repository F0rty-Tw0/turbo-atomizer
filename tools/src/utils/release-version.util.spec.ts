import { describe, expect, it } from 'vitest';

import { bumpVersion, latestReleaseTag, readReleaseVersion } from './release-version.util.ts';

describe('FEATURE: release version', (): void => {
  describe('GIVEN an X.Y.Z version', (): void => {
    it('WHEN it is read THEN it is returned unchanged', (): void => {
      const version = readReleaseVersion('1.2.3');

      expect(version).toBe('1.2.3');
    });

    it('WHEN it is bumped by minor THEN the patch resets to 0', (): void => {
      const version = bumpVersion('0.0.1', 'minor');

      expect(version).toBe('0.1.0');
    });

    it('WHEN it is bumped by patch THEN the patch increments numerically', (): void => {
      const version = bumpVersion('0.1.9', 'patch');

      expect(version).toBe('0.1.10');
    });

    it('WHEN it is bumped by major THEN minor and patch reset to 0', (): void => {
      const version = bumpVersion('1.2.3', 'major');

      expect(version).toBe('2.0.0');
    });
  });

  describe('GIVEN a prerelease version', (): void => {
    it('WHEN it is read THEN it is refused as not X.Y.Z', (): void => {
      const read = (): string => readReleaseVersion('1.0.0-rc.1');

      expect(read).toThrow('Release version must be X.Y.Z, got "1.0.0-rc.1".');
    });
  });

  describe('GIVEN release and non-release tags', (): void => {
    it('WHEN the latest release tag is picked THEN versions compare numerically and non-X.Y.Z tags are skipped', (): void => {
      const tag = latestReleaseTag(['v0.9.0', 'v0.10.0', 'v1.0.0-rc.1', 'vnext']);

      expect(tag).toBe('v0.10.0');
    });

    it('WHEN tags differ only in major THEN the highest major wins', (): void => {
      const tag = latestReleaseTag(['v2.0.0', 'v10.0.0', 'v9.9.9']);

      expect(tag).toBe('v10.0.0');
    });

    it('WHEN tags differ only in patch THEN the patch compares numerically', (): void => {
      const tag = latestReleaseTag(['v1.0.2', 'v1.0.10']);

      expect(tag).toBe('v1.0.10');
    });
  });

  describe('GIVEN no tags', (): void => {
    it('WHEN the latest release tag is picked THEN it is null', (): void => {
      const tag = latestReleaseTag([]);

      expect(tag).toBeNull();
    });
  });
});
