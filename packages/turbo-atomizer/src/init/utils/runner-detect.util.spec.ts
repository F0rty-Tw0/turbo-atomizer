import { describe, expect, it } from 'vitest';

import type { RunnerName } from '../../shared/runner/common/runner.type.ts';
import type { RunnerCandidate } from '../common/init.type.ts';
import { detectRunners } from './runner-detect.util.ts';

type DetectCase = {
  readonly expected: RunnerName[];
  readonly playwrightFile: string | undefined;
  readonly vitestFile: string | undefined;
};

describe('FEATURE: runner detection', (): void => {
  describe('GIVEN the first config file found for each runner', (): void => {
    const cases: DetectCase[] = [
      { expected: ['playwright'], playwrightFile: 'playwright.config.ts', vitestFile: undefined },
      { expected: ['playwright'], playwrightFile: 'playwright.config.ts', vitestFile: 'vite.config.ts' },
      { expected: ['vitest'], playwrightFile: undefined, vitestFile: 'vitest.config.mts' },
      { expected: ['vitest'], playwrightFile: undefined, vitestFile: 'vite.config.ts' },
      { expected: ['playwright', 'vitest'], playwrightFile: 'playwright.config.ts', vitestFile: 'vitest.config.ts' },
      { expected: [], playwrightFile: undefined, vitestFile: undefined }
    ];

    it.each(cases)(
      'WHEN the files are $playwrightFile and $vitestFile THEN the runners are $expected',
      ({ expected, playwrightFile, vitestFile }): void => {
        const candidates: RunnerCandidate[] = [
          { configFile: playwrightFile, name: 'playwright' },
          { configFile: vitestFile, name: 'vitest' }
        ];

        const runners = detectRunners(candidates);

        expect(runners).toStrictEqual(expected);
      }
    );
  });
});
