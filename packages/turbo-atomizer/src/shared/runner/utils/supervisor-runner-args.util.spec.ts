import { describe, expect, it } from 'vitest';

import { supervisorRunnerArgs } from './supervisor-runner-args.util.ts';

describe('FEATURE: supervisor runner args', (): void => {
  describe('GIVEN the playwright runner', (): void => {
    it('WHEN the args are built THEN the name is left out', (): void => {
      expect(supervisorRunnerArgs('playwright')).toStrictEqual([]);
    });
  });

  describe('GIVEN the vitest runner', (): void => {
    it('WHEN the args are built THEN they hold its name', (): void => {
      expect(supervisorRunnerArgs('vitest')).toStrictEqual(['vitest']);
    });
  });
});
