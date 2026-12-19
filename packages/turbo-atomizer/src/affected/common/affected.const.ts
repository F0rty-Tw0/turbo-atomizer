/** One failing file task does not cancel the others (spec §3 "CI flags"). */
export const CONTINUE_FLAG = '--continue=dependencies-successful';

/** What turbo compares with when it gets no base: any ref named `main`, also a tag. */
export const FIRST_DEFAULT_BASE = 'main';

/** What turbo compares with when there is no `main`. */
export const SECOND_DEFAULT_BASE = 'master';

export const GITHUB_EVENT_ENV = 'GITHUB_EVENT_NAME';

export const GITHUB_PUSH_EVENT = 'push';
