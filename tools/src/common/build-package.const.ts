import type { DependencyField, EntryBuild, PackageBinMap, PackageExportConditions, PackageExportMap } from './build-package.type.ts';

const esmBuild: EntryBuild = {
  entryNames: [
    'cli',
    'index',
    'playwright',
    'supervisor',
    'vitest',
    'vitest-global-setup',
    'vitest-list',
    'vitest-merge',
    'vitest-run'
  ],
  extension: '.js',
  format: 'esm'
};

const cjsBuild: EntryBuild = {
  entryNames: ['count-reporter', 'exec', 'merge-status-reporter', 'playwright', 'vitest'],
  extension: '.cjs',
  format: 'cjs'
};

export const ENTRY_BUILDS: EntryBuild[] = [esmBuild, cjsBuild];

const indexExport: PackageExportConditions = {
  types: './index.d.ts',
  default: './index.js'
};

const countReporterExport: PackageExportConditions = {
  default: './count-reporter.cjs'
};

const execExport: PackageExportConditions = {
  require: './exec.cjs'
};

const playwrightExport: PackageExportConditions = {
  types: './playwright.d.ts',
  import: './playwright.js',
  require: './playwright.cjs'
};

const vitestExport: PackageExportConditions = {
  types: './vitest.d.ts',
  import: './vitest.js',
  require: './vitest.cjs'
};

export const PACKAGE_EXPORTS: PackageExportMap = {
  '.': indexExport,
  './count-reporter': countReporterExport,
  './exec': execExport,
  './package.json': './package.json',
  './playwright': playwrightExport,
  './schema.json': './schema.json',
  './vitest': vitestExport
};

export const PACKAGE_BIN: PackageBinMap = {
  'turbo-atomizer': './cli.js'
};

export const PUBLISHED_FILES = ['**/*.js', '**/*.cjs', '**/*.d.ts', 'schema.json', 'AGENTS.md'];

export const WORKSPACE_ASSETS = ['LICENSE'];

export const PACKAGE_ASSETS = ['README.md', 'AGENTS.md'];

export const CONFIG_SCHEMA_MODULE = 'src/shared/config/common/atomizer-config.schema.ts';

export const DEPENDENCY_FIELDS: DependencyField[] = ['dependencies', 'optionalDependencies', 'peerDependencies'];
