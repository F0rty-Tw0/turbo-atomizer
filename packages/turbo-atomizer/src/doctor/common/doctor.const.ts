import type { DoctorFinding } from './doctor-finding.type.ts';

/** Reporters Playwright ships; any other name is a custom reporter. */
export const BUILT_IN_REPORTERS = ['blob', 'dot', 'github', 'html', 'json', 'junit', 'line', 'list', 'null'];

/** Prefix turbo resolves against the workspace root in `inputs`. */
export const TURBO_ROOT_PREFIX = '$TURBO_ROOT$/';

export const HELPER_MISSING_FINDING: DoctorFinding = {
  level: 'error',
  code: 'helper-missing',
  message: 'The Playwright config reports no turbo-atomizer metadata; wrap it in `withAtomizer(config)`.'
};
