import { afterEach, describe, expect, it, vi } from 'vitest';

import { freePorts } from './free-port.spec.util.ts';
import { e2eSpecFiles, portRangeOf } from './port-range.spec.util.ts';
import type { PortRange } from '../common/port-range.type.ts';

const THIS_FILE = 'src/test/utils/free-port.spec.ts';
const FILES = ['src/a.spec.ts', 'src/b.spec.ts', 'src/test/utils/c.spec.ts'];
const FIRST_RANGE: PortRange = { size: 4000, start: 20_000 };
const LAST_RANGE: PortRange = { size: 4000, start: 28_000 };
/** The first port after the ones the suite may use. */
const PORTS_END = 32_000;

const endOf = (range: PortRange): number => range.start + range.size;

describe('FEATURE: e2e ports', (): void => {
  describe('GIVEN three spec files', (): void => {
    it('WHEN the first one gets its range THEN it is the first third', (): void => {
      expect(portRangeOf(FILES, 'src/a.spec.ts')).toStrictEqual(FIRST_RANGE);
    });

    it('WHEN the last one gets its range THEN it is the last third', (): void => {
      expect(portRangeOf(FILES, 'src/test/utils/c.spec.ts')).toStrictEqual(LAST_RANGE);
    });

    it('WHEN they are listed in another order THEN the range stays the same', (): void => {
      const reversed = FILES.toReversed();

      expect(portRangeOf(reversed, 'src/a.spec.ts')).toStrictEqual(FIRST_RANGE);
    });

    it('WHEN the path has Windows separators THEN the range stays the same', (): void => {
      expect(portRangeOf(FILES, String.raw`src\test\utils\c.spec.ts`)).toStrictEqual(LAST_RANGE);
    });

    it('WHEN a file is not one of them THEN it throws and names the file', (): void => {
      expect((): PortRange => portRangeOf(FILES, 'src/gone.spec.ts')).toThrow('src/gone.spec.ts');
    });
  });

  describe('GIVEN the spec files of this package', (): void => {
    it('WHEN they are listed THEN the ones in test/utils are in and the ones of fixtures are not', (): void => {
      const files = e2eSpecFiles();

      expect(files).toContain('src/doctor.spec.ts');
      expect(files).toContain(THIS_FILE);
      expect(files.some((file): boolean => file.includes('fixtures/'))).toBe(false);
    });

    it('WHEN each one gets its range THEN no two overlap and all stay below 32000', (): void => {
      const files = e2eSpecFiles();
      const ranges = files.map((file): PortRange => portRangeOf(files, file));
      const ends = ranges.map(endOf);
      const nextStarts = ranges.slice(1).map((range): number => range.start);
      const areApart = nextStarts.every((start, index): boolean => start >= Number(ends[index]));

      expect(areApart).toBe(true);
      expect(Math.max(...ends)).toBeLessThanOrEqual(PORTS_END);
    });
  });

  describe('GIVEN a run in which every vitest process has its own pool ids', (): void => {
    afterEach((): void => {
      vi.unstubAllEnvs();
    });

    it.each(['1', '2'])(
      'WHEN ports are taken with pool id %s THEN they are in the range of this file',
      async (poolId): Promise<void> => {
        const range = portRangeOf(e2eSpecFiles(), THIS_FILE);

        vi.stubEnv('VITEST_POOL_ID', poolId);

        const ports = await freePorts(2);
        const areInRange = ports.every((port): boolean => port >= range.start && port < endOf(range));

        expect(new Set(ports).size).toBe(2);
        expect(areInRange, ports.join(', ')).toBe(true);
      }
    );
  });

  it('TRIAL ONLY: fails in the first attempt', (): void => {
    expect(process.env['ATOMIZER_TRIAL_FAIL']).not.toBe('1');
  });
});
