import type { VitestReporterPlugin, VitestReporterPluginOptions, VitestTestConfig } from '../common/vitest-run.type.ts';

const BLOB_REPORTER = 'blob';

/** `undefined` for a reporter instance. */
const reporterNameOf = (reporter: unknown): string | undefined => {
  const name: unknown = Array.isArray(reporter) ? reporter[0] : reporter;

  if (typeof name !== 'string') return undefined;

  return name;
};

const reporterOptionsOf = (reporter: unknown): object | undefined => {
  const options: unknown = Array.isArray(reporter) ? reporter[1] : undefined;

  if (typeof options !== 'object' || options === null) return undefined;

  return options;
};

const isBlobReporter = (reporter: unknown): boolean => {
  return reporterNameOf(reporter) === BLOB_REPORTER;
};

const toReporterList = (reporters: VitestTestConfig['reporters']): unknown[] => {
  if (reporters === undefined) return [];

  if (Array.isArray(reporters)) return reporters;

  return [reporters];
};

/**
 * By reporter name, the options that move its report to the slug dir. An option on the reporter wins over
 * `test.outputFile`. vitest 5's html reporter has no `outputFile`, only `outputDir`.
 */
const toRedirects = (options: VitestReporterPluginOptions): Map<string, object> => {
  const redirects = new Map<string, object>();

  if (options.mode === 'merge') return redirects;

  const { blob, html, json, junit } = options.paths;

  redirects.set(BLOB_REPORTER, { outputFile: blob });
  redirects.set('html', { outputDir: html });
  redirects.set('json', { outputFile: json });
  redirects.set('junit', { outputFile: junit });

  return redirects;
};

const redirectReporter = (reporter: unknown, redirects: Map<string, object>): unknown => {
  const name = reporterNameOf(reporter);

  if (name === undefined) return reporter;

  const ownOptions = reporterOptionsOf(reporter);
  const redirect = redirects.get(name);
  const reporterOptions = { ...ownOptions, ...redirect };

  return [name, reporterOptions];
};

const pickReporters = (configured: unknown[], options: VitestReporterPluginOptions): unknown[] => {
  const present = configured.length === 0 ? options.defaultReporters : configured;
  const kept = present.filter((reporter): boolean => !isBlobReporter(reporter));

  if (options.mode === 'merge') return kept.length === 0 ? options.defaultReporters : kept;

  const keptNames = kept.map(reporterNameOf);
  const added = new Set(options.addReporters);

  for (const name of [BLOB_REPORTER, ...keptNames]) {
    if (name !== undefined) added.delete(name);
  }

  return [...kept, ...added, BLOB_REPORTER];
};

/**
 * Changes only the reporters and coverage of the user's vitest config. `enforce: 'post'` runs it after the user's own
 * plugins. It edits the config in place, because Vite would append a returned `reporters` list to the old one.
 */
export const vitestReporterPlugin = (options: VitestReporterPluginOptions): VitestReporterPlugin => {
  const redirects = toRedirects(options);
  const plugin: VitestReporterPlugin = {
    config: (userConfig): void => {
      const test = userConfig.test ?? {};
      const configured = toReporterList(test.reporters);
      const picked = pickReporters(configured, options);
      const reporters = picked.map((reporter): unknown => redirectReporter(reporter, redirects));
      const coverage = { ...test.coverage, enabled: false };

      Object.assign(test, { coverage, reporters });
      Object.assign(userConfig, { test });
    },
    enforce: 'post',
    name: 'turbo-atomizer:reporters'
  };

  return plugin;
};
