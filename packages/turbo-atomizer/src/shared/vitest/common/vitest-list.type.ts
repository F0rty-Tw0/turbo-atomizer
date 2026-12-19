import type { Vitest } from 'vitest/node';

import type { DescribeOptions } from '../../runner/common/runner.type.ts';

type ListTarget = {
  readonly configFile: string;
  readonly resultFile: string;
};

/** The JSON argument of the `vitest-list` child script. */
export type VitestListInput = DescribeOptions & ListTarget;

/** The part of vitest's `TestProject` the listing reads. */
export type VitestProject = {
  readonly isBrowserEnabled: () => boolean;
  readonly name: string;
};

/** The part of vitest's `TestSpecification` the listing reads. */
export type VitestSpecification = {
  readonly moduleId: string;
  readonly pool: string;
  readonly project: VitestProject;
};

export type VitestConfig = Vitest['config'];
