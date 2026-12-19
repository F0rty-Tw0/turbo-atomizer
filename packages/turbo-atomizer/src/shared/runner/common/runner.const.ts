import type { DescribeOptions } from './runner.type.ts';

/** For callers that need only the config facts: no spec files, no server env. */
export const METADATA_ONLY: DescribeOptions = { captureServerEnv: false, listSpecs: false };
