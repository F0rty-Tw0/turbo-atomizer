/** One failing file task does not cancel the others (spec §3 "CI flags"). */
export const CONTINUE_FLAG = '--continue=dependencies-successful';

/** The branches turbo compares with when it gets no base. */
export const DEFAULT_BRANCHES = ['main', 'master'];

export const GITHUB_EVENT_ENV = 'GITHUB_EVENT_NAME';

export const GITHUB_PUSH_EVENT = 'push';
