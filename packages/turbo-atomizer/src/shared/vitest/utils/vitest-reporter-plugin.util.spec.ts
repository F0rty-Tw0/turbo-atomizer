import { describe, expect, it } from 'vitest';

import { vitestReporterPlugin } from './vitest-reporter-plugin.util.ts';
import type { ReporterEntry, VitestReporterPluginOptions, VitestTestConfig } from '../common/vitest-run.type.ts';

type FileRow = {
  readonly added: string[];
  readonly after: unknown[];
  readonly configured: VitestTestConfig['reporters'];
  readonly state: string;
};

type MergeRow = Omit<FileRow, 'added'>;

class OwnReporter {
  public readonly name = 'own';
}

const instance = new OwnReporter();
const defaultReporters: ReporterEntry[] = ['default'];
const paths = { blob: '/s/blob.json', html: '/s/html', json: '/s/report.json', junit: '/s/junit.xml' };
const BLOB = ['blob', { outputFile: '/s/blob.json' }];
const HTML = ['html', { outputDir: '/s/html' }];
const JSON_REPORT = ['json', { outputFile: '/s/report.json' }];
const JUNIT = ['junit', { outputFile: '/s/junit.xml' }];
const OWN_JSON: ReporterEntry = ['json', { outputFile: 'own.json' }];

const FILE_ROWS: FileRow[] = [
  { state: 'no reporter', configured: undefined, added: [], after: [['default', {}], BLOB] },
  { state: 'an empty list', configured: [], added: [], after: [['default', {}], BLOB] },
  { state: 'one name', configured: 'dot', added: [], after: [['dot', {}], BLOB] },
  { state: 'one instance, no list', configured: instance, added: [], after: [instance, BLOB] },
  { state: 'its own blob path', configured: [['blob', { outputFile: 'own.json' }]], added: [], after: [BLOB] },
  {
    state: 'its own report paths',
    configured: [['html', { outputDir: 'x' }], ['json', { outputFile: 'x' }], 'junit'],
    added: [],
    after: [HTML, JSON_REPORT, JUNIT, BLOB]
  },
  {
    state: 'a junit option that is no path',
    configured: [['junit', { suiteName: 'unit' }]],
    added: [],
    after: [['junit', { outputFile: '/s/junit.xml', suiteName: 'unit' }], BLOB]
  },
  { state: 'an instance', configured: [instance], added: ['json'], after: [instance, JSON_REPORT, BLOB] },
  { state: 'the added reporter', configured: ['json'], added: ['json'], after: [JSON_REPORT, BLOB] },
  { state: 'a reporter', configured: ['dot'], added: ['tap', 'tap', 'blob'], after: [['dot', {}], ['tap', {}], BLOB] }
];

const MERGE_ROWS: MergeRow[] = [
  { state: 'a blob reporter', configured: ['blob', OWN_JSON, instance], after: [OWN_JSON, instance] },
  { state: 'only a blob reporter', configured: ['blob'], after: [['default', {}]] },
  { state: 'no reporter', configured: undefined, after: [['default', {}]] }
];

const fileOptions = (addReporters: string[]): VitestReporterPluginOptions => {
  const options: VitestReporterPluginOptions = { addReporters, defaultReporters, mode: 'file', paths };

  return options;
};

const MERGE_OPTIONS: VitestReporterPluginOptions = { defaultReporters, mode: 'merge' };

describe('FEATURE: vitest reporter plugin', (): void => {
  describe('GIVEN the plugin of a file run', (): void => {
    it.each(FILE_ROWS)(
      'WHEN the config has $state and $added is added THEN every report goes to the slug dir',
      ({ added, after, configured }): void => {
        const test: VitestTestConfig = { reporters: configured };
        const plugin = vitestReporterPlugin(fileOptions(added));

        plugin.config({ test });

        expect(test.reporters).toStrictEqual(after);
      }
    );

    it('WHEN the config has an instance THEN that same instance is kept', (): void => {
      const test: VitestTestConfig = { reporters: [instance] };
      const plugin = vitestReporterPlugin(fileOptions([]));

      plugin.config({ test });

      expect(test).toHaveProperty(['reporters', 0], instance);
    });

    it('WHEN the config has no test options THEN they are created', (): void => {
      const userConfig = {};
      const plugin = vitestReporterPlugin(fileOptions([]));

      plugin.config(userConfig);

      const coverage = { enabled: false };
      const reporters = [['default', {}], BLOB];
      const test = { coverage, reporters };

      expect(userConfig).toStrictEqual({ test });
    });
  });

  describe('GIVEN the plugin of a merge', (): void => {
    it.each(MERGE_ROWS)('WHEN the config has $state THEN only blob is removed', ({ after, configured }): void => {
      const test: VitestTestConfig = { reporters: configured };
      const plugin = vitestReporterPlugin(MERGE_OPTIONS);

      plugin.config({ test });

      expect(test.reporters).toStrictEqual(after);
    });
  });

  describe('GIVEN a config with coverage on', (): void => {
    it.each([fileOptions([]), MERGE_OPTIONS])(
      'WHEN the $mode plugin runs THEN coverage is off and its other options stay',
      (options): void => {
        const coverage = { enabled: true, reporter: ['text'] };
        const test: VitestTestConfig = { coverage };
        const plugin = vitestReporterPlugin(options);

        plugin.config({ test });

        expect(test.coverage).toStrictEqual({ enabled: false, reporter: ['text'] });
      }
    );
  });
});
