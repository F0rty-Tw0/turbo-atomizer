import { describe, expect, it } from 'vitest';

import { runnerConfigFields } from './runner-config-fields.util.ts';

describe('FEATURE: runner config fields', (): void => {
  describe('GIVEN the playwright runner', (): void => {
    it('WHEN the fields are built THEN there are none, since it is the default', (): void => {
      expect(runnerConfigFields('playwright')).toStrictEqual({});
    });
  });

  describe('GIVEN the vitest runner', (): void => {
    it('WHEN the fields are built THEN they name it', (): void => {
      expect(runnerConfigFields('vitest')).toStrictEqual({ runner: 'vitest' });
    });
  });
});
