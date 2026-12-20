import type { PeerName } from '../../shared/workspace/common/workspace.type.ts';
import type { DoctorFinding } from './doctor-finding.type.ts';

/** Reporters Playwright ships; any other name is a custom reporter. */
export const BUILT_IN_REPORTERS = ['blob', 'dot', 'github', 'html', 'json', 'junit', 'line', 'list', 'null'];

/** Reporters vitest accepts by name; `html` is a package of its own. Written out, because `src` must not load vitest at run time. */
export const VITEST_BUILT_IN_REPORTERS = [
  'agent',
  'blob',
  'default',
  'dot',
  'github-actions',
  'hanging-process',
  'html',
  'json',
  'junit',
  'minimal',
  'tap',
  'tap-flat',
  'tree',
  'verbose'
];

/** The code of a peer version above the tested range, by npm package name. A peer without one has no upper limit. */
export const UNTESTED_CODES: Partial<Record<PeerName, DoctorFinding['code']>> = {
  turbo: 'turbo-untested',
  vitest: 'vitest-untested'
};

/** Prefix turbo resolves against the workspace root in `inputs`. */
export const TURBO_ROOT_PREFIX = '$TURBO_ROOT$/';

export const HELPER_MISSING_FINDING: DoctorFinding = {
  level: 'error',
  code: 'helper-missing',
  message: 'The Playwright config reports no turbo-atomizer metadata; wrap it in `withAtomizer(config)`.'
};
