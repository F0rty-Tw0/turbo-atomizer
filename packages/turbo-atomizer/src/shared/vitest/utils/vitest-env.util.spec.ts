import { describe, expect, it } from 'vitest';

import { TURBO_ATOMIZER_ENV } from '../../atomizer/common/atomizer.const.ts';
import { toVitestEnv } from './vitest-env.util.ts';

const NODE_ENV_KEY = 'NODE_ENV';

describe('FEATURE: vitest env', (): void => {
  describe('GIVEN an env without NODE_ENV', (): void => {
    it('WHEN it is converted with extra vars THEN the vars of the vitest command line are added', (): void => {
      const env = toVitestEnv({ A: '1' }, { B: '2' });

      const expected = { A: '1', B: '2', [NODE_ENV_KEY]: 'test', TEST: 'true', [TURBO_ATOMIZER_ENV]: '1', VITEST: 'true' };

      expect(env).toStrictEqual(expected);
    });
  });

  describe('GIVEN an env with NODE_ENV', (): void => {
    it('WHEN it is converted THEN NODE_ENV is kept', (): void => {
      const env = toVitestEnv({ [NODE_ENV_KEY]: 'production' });

      expect(env).toHaveProperty(NODE_ENV_KEY, 'production');
    });
  });
});
