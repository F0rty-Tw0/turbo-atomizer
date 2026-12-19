import type { WebServerFact } from '../../atomizer/common/atomizer.type.ts';

type ReuseFact = {
  readonly reuseExistingServer?: boolean | undefined;
};

export type VitestServerFact = WebServerFact & ReuseFact;

/** The value of `test.provide['turbo-atomizer']` in the vitest config. */
export type VitestProvided = {
  readonly webServers: VitestServerFact[];
};
