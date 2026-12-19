import { TURBO_ATOMIZER_ENV } from '../../atomizer/common/atomizer.const.ts';

const NODE_ENV_KEY = 'NODE_ENV';

/** The env of a child that calls vitest's Node API. Only vitest's command line sets `VITEST`, `TEST` and `NODE_ENV`, so they are set here. */
export const toVitestEnv = (baseEnv: NodeJS.ProcessEnv, extraEnv: Record<string, string> = {}): NodeJS.ProcessEnv => {
  const env: NodeJS.ProcessEnv = {
    ...baseEnv,
    [NODE_ENV_KEY]: baseEnv[NODE_ENV_KEY] ?? 'test',
    TEST: 'true',
    [TURBO_ATOMIZER_ENV]: '1',
    VITEST: 'true',
    ...extraEnv
  };

  return env;
};
