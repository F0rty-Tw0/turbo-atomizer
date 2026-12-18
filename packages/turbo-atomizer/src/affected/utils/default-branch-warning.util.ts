import { SCM_BASE_ENV } from '../../shared/turbo/common/turbo.const.ts';
import { DEFAULT_BRANCHES, GITHUB_EVENT_ENV, GITHUB_PUSH_EVENT } from '../common/affected.const.ts';

/**
 * The warning for a run that found nothing because turbo compared the default branch with itself, else `undefined`.
 * On a GitHub push turbo takes the base from the event, so there the empty result is real.
 */
export const defaultBranchWarning = (branch: string | undefined, env: NodeJS.ProcessEnv): string | undefined => {
  const base = env[SCM_BASE_ENV] ?? '';
  const hasBase = base !== '' || env[GITHUB_EVENT_ENV] === GITHUB_PUSH_EVENT;

  if (hasBase || branch === undefined) return undefined;

  const isDefaultBranch = DEFAULT_BRANCHES.includes(branch);

  if (!isDefaultBranch) return undefined;

  return `on ${branch}, only uncommitted changes are compared. Set ${SCM_BASE_ENV} (for example HEAD~1) to compare with an earlier commit`;
};
