import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/** The branch checked out in `directory`; `undefined` when HEAD is detached, outside a repository or without git. */
export const currentGitBranch = async (directory: string): Promise<string | undefined> => {
  try {
    const { stdout } = await execFileAsync('git', ['branch', '--show-current'], { cwd: directory });
    const branch = stdout.trim();

    return branch === '' ? undefined : branch;
  } catch {
    return undefined;
  }
};

/** Whether `name` is a branch, tag or other ref of the repository in `directory`; `false` outside a repository or without git. */
export const hasGitRef = async (directory: string, name: string): Promise<boolean> => {
  try {
    await execFileAsync('git', ['rev-parse', '--verify', '--quiet', name], { cwd: directory });

    return true;
  } catch {
    return false;
  }
};
