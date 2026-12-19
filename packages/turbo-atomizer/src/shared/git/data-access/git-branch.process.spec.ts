import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { currentGitBranch, hasGitRef } from './git-branch.process.ts';

const GIT_IDENTITY = [
  '-c',
  'user.name=turbo-atomizer',
  '-c',
  'user.email=test@turbo-atomizer.invalid',
  '-c',
  'commit.gpgsign=false',
  '-c',
  'tag.gpgsign=false'
];

describe('FEATURE: git branch process', (): void => {
  let directory: string;

  const runGit = (args: string[]): void => {
    execFileSync('git', [...GIT_IDENTITY, ...args], { cwd: directory, stdio: 'pipe' });
  };

  beforeEach(async (): Promise<void> => {
    directory = await mkdtemp(join(tmpdir(), 'atomizer-git-'));
  });

  afterEach(async (): Promise<void> => {
    await rm(directory, { force: true, recursive: true });
  });

  describe('GIVEN a repository with a commit on main', (): void => {
    beforeEach((): void => {
      runGit(['init', '--quiet', '--initial-branch=main']);
      runGit(['commit', '--quiet', '--allow-empty', '--message', 'fixture']);
    });

    it('WHEN main is checked out THEN its name is returned', async (): Promise<void> => {
      const branch = await currentGitBranch(directory);

      expect(branch).toBe('main');
    });

    it('WHEN asked for main THEN the ref exists', async (): Promise<void> => {
      const hasMain = await hasGitRef(directory, 'main');

      expect(hasMain).toBe(true);
    });

    it('WHEN asked for a branch that nobody made THEN the ref does not exist', async (): Promise<void> => {
      const hasMaster = await hasGitRef(directory, 'master');

      expect(hasMaster).toBe(false);
    });

    it('WHEN asked for a name that only a tag has THEN the ref exists', async (): Promise<void> => {
      runGit(['tag', 'master']);

      const hasMaster = await hasGitRef(directory, 'master');

      expect(hasMaster).toBe(true);
    });

    it('WHEN HEAD is detached THEN undefined is returned', async (): Promise<void> => {
      runGit(['checkout', '--quiet', '--detach']);

      const branch = await currentGitBranch(directory);

      expect(branch).toBeUndefined();
    });
  });

  describe('GIVEN a directory outside any repository', (): void => {
    it('WHEN read THEN undefined is returned', async (): Promise<void> => {
      const branch = await currentGitBranch(directory);

      expect(branch).toBeUndefined();
    });
  });

  describe('GIVEN a directory that does not exist, so git cannot start', (): void => {
    it('WHEN read THEN undefined is returned', async (): Promise<void> => {
      const branch = await currentGitBranch(join(directory, 'missing'));

      expect(branch).toBeUndefined();
    });
  });
});
