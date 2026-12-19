import { SCM_BASE_ENV } from '../../shared/turbo/common/turbo.const.ts';
import { FIRST_DEFAULT_BASE, GITHUB_EVENT_ENV, GITHUB_PUSH_EVENT, SECOND_DEFAULT_BASE } from '../common/affected.const.ts';

/**
 * The warning for a run that found nothing because turbo compared the default branch with itself, else `undefined`.
 * The empty result is real, so there is no warning, on a GitHub push, where turbo takes the base from the event, and on
 * `master` in a repository that also has a `main`, where turbo compares with `main`.
 */
export const defaultBranchWarning = (branch: string | undefined, hasMain: boolean, env: NodeJS.ProcessEnv): string | undefined => {
  const base = env[SCM_BASE_ENV] ?? '';
  const hasBase = base !== '' || env[GITHUB_EVENT_ENV] === GITHUB_PUSH_EVENT;

  if (hasBase || branch === undefined) return undefined;

  const defaultBase = hasMain ? FIRST_DEFAULT_BASE : SECOND_DEFAULT_BASE;
  const isComparedWithItself = branch === FIRST_DEFAULT_BASE || branch === defaultBase;

  if (!isComparedWithItself) return undefined;

  return `on ${branch}, only uncommitted changes are compared. Set ${SCM_BASE_ENV} (for example HEAD~1) to compare with an earlier commit`;
};
