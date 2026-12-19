import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, readdir, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildPackage } from './build-package.ts';
import type { PackageManifest } from './common/build-package.type.ts';
import {
  binTargets,
  catalogSpecifiers,
  exportTargets,
  importTargets,
  readPublishedManifest,
  requireTargets
} from './test/utils/published-manifest.spec.util.ts';

const execFileAsync = promisify(execFile);

const packageRoot = resolve(import.meta.dirname, '../../packages/turbo-atomizer');

// exec.cjs runs exec as soon as it loads; exiting synchronously after the loop proves every require() returned without letting that run start.
const REQUIRE_SCRIPT = 'for (const target of process.argv.slice(1)) require(target); process.exit(0);';

const REPOSITORY_URL = 'git+https://github.com/F0rty-Tw0/turbo-atomizer.git';

const DESCRIPTION = 'One turbo task per Playwright or vitest spec file, with a shared web server and merged reports';

const OPTIONAL = { optional: true };

const OPTIONAL_PEERS = { '@playwright/test': OPTIONAL, vitest: OPTIONAL };

const PEERS = { '@playwright/test': '>=1.66.1', turbo: '>=2.11.17 <2.12.0', vitest: '>=5.1.2 <6' };

const IMPORT_SCRIPT = 'for (const target of process.argv.slice(1)) await import(target);';

const ENTRY_FILES = [
  'cli.js',
  'count-reporter.cjs',
  'exec.cjs',
  'index.d.ts',
  'index.js',
  'merge-status-reporter.cjs',
  'playwright.cjs',
  'playwright.d.ts',
  'playwright.js',
  'schema.json',
  'supervisor.js',
  'vitest-global-setup.js',
  'vitest-list.js',
  'vitest-merge.js',
  'vitest-run.js',
  'vitest.cjs',
  'vitest.d.ts',
  'vitest.js'
];

const VITEST_FILES = [
  'vitest-global-setup.js',
  'vitest-list.js',
  'vitest-merge.js',
  'vitest-run.js',
  'vitest.cjs',
  'vitest.d.ts',
  'vitest.js'
];

const PRINT_SETUP = "process.stdout.write(withAtomizer({}, { webServer: { command: 'x' } }).test.globalSetup[0]);";

const SETUP_PATH_SCRIPTS = [
  ['require()', ['-e', `const { withAtomizer } = require(process.argv[1]); ${PRINT_SETUP}`], './vitest.cjs'],
  ['import()', ['--input-type=module', '-e', `const { withAtomizer } = await import(process.argv[1]); ${PRINT_SETUP}`], './vitest.js']
] as const;

describe('FEATURE: build package', (): void => {
  describe('GIVEN the turbo-atomizer package built into a temp dir', (): void => {
    let outDir = '';

    beforeAll(async (): Promise<void> => {
      outDir = await mkdtemp(join(tmpdir(), 'build-package-'));
      await buildPackage('packages/turbo-atomizer', outDir);
      await symlink(join(packageRoot, 'node_modules'), join(outDir, 'node_modules'), 'junction');
    });

    afterAll(async (): Promise<void> => {
      await rm(outDir, { force: true, recursive: true });
    });

    describe('WHEN the published manifest is read', (): void => {
      let manifest: PackageManifest;

      beforeAll((): void => {
        manifest = readPublishedManifest(outDir);
      });

      it('THEN ./exec is required from a .cjs file', (): void => {
        const cjsPath: unknown = expect.stringMatching(/\.cjs$/);

        expect(manifest).toHaveProperty(['exports', './exec', 'require'], cjsPath);
      });

      it('THEN ./schema.json is exported', (): void => {
        expect(manifest).toHaveProperty(['exports', './schema.json'], './schema.json');
      });

      it('THEN schema.json is a published file', (): void => {
        const files: unknown = expect.arrayContaining(['schema.json']);

        expect(manifest).toHaveProperty(['files'], files);
      });

      it('THEN AGENTS.md is a published file', (): void => {
        const files: unknown = expect.arrayContaining(['AGENTS.md']);

        expect(manifest).toHaveProperty(['files'], files);
      });

      it('THEN the turbo-atomizer bin points at cli.js', (): void => {
        expect(manifest).toHaveProperty(['bin', 'turbo-atomizer'], './cli.js');
      });

      it('THEN engines.node is >=24', (): void => {
        expect(manifest).toHaveProperty(['engines', 'node'], '>=24');
      });

      it('THEN repository.url is the GitHub repo npm provenance checks against', (): void => {
        expect(manifest).toHaveProperty(['repository', 'url'], REPOSITORY_URL);
      });

      it('THEN the peers are turbo and both test tools, each with its range', (): void => {
        expect(manifest).toHaveProperty(['peerDependencies'], PEERS);
      });

      it('THEN both test tools are optional peers and turbo is a required one', (): void => {
        expect(manifest).toHaveProperty(['peerDependenciesMeta'], OPTIONAL_PEERS);
      });

      it('THEN the description names both test tools', (): void => {
        expect(manifest).toHaveProperty(['description'], DESCRIPTION);
      });

      it('THEN the keywords name both test tools', (): void => {
        const keywords: unknown = expect.arrayContaining(['playwright', 'vitest']);

        expect(manifest).toHaveProperty(['keywords'], keywords);
      });

      it('THEN no catalog specifier is left', (): void => {
        const specifiers = catalogSpecifiers(manifest);

        expect(specifiers).toStrictEqual([]);
      });

      it('THEN every export and bin target exists in the output dir', (): void => {
        const exported = exportTargets(manifest);
        const bins = binTargets(manifest);
        const targets = [...exported, ...bins];

        const missing = targets.filter((target): boolean => !existsSync(join(outDir, target)));

        expect(missing).toStrictEqual([]);
      });

      it('THEN every require and .cjs export target loads with require() in node', async (): Promise<void> => {
        const targets = requireTargets(manifest);
        const paths = targets.map((target): string => join(outDir, target));

        const { stderr } = await execFileAsync(
          process.execPath,
          ['--no-experimental-require-module', '-e', REQUIRE_SCRIPT, ...paths],
          { cwd: outDir }
        );

        expect(targets).not.toStrictEqual([]);
        expect(stderr).toBe('');
      });

      it('THEN every import and default .js export target loads with import() in node', async (): Promise<void> => {
        const targets = importTargets(manifest);
        const urls = targets.map((target): string => pathToFileURL(join(outDir, target)).href);

        const { stderr } = await execFileAsync(process.execPath, ['--input-type=module', '-e', IMPORT_SCRIPT, ...urls]);

        expect(targets).not.toStrictEqual([]);
        expect(stderr).toBe('');
      });
    });

    describe('WHEN cli.js runs with its runtime dependencies installed next to it', (): void => {
      it('THEN --version prints the manifest version', async (): Promise<void> => {
        const manifest = readPublishedManifest(outDir);
        const cliPath = join(outDir, 'cli.js');

        const { stdout } = await execFileAsync(process.execPath, [cliPath, '--version']);

        expect(stdout).toBe(`${manifest.version}\n`);
      });

      it('THEN --help prints the usage', async (): Promise<void> => {
        const cliPath = join(outDir, 'cli.js');

        const { stdout } = await execFileAsync(process.execPath, [cliPath, '--help']);

        expect(stdout).toContain('merge-reports');
      });
    });

    it('WHEN the output dir is listed THEN every entry file exists', async (): Promise<void> => {
      const files = await readdir(outDir);

      expect(files).toStrictEqual(expect.arrayContaining(ENTRY_FILES));
    });

    it.each(VITEST_FILES)('WHEN %s is read THEN it does not mention @playwright/test', async (file): Promise<void> => {
      const text = await readFile(join(outDir, file), 'utf8');

      expect(text).not.toContain('@playwright/test');
    });

    it.each(SETUP_PATH_SCRIPTS)(
      'WHEN withAtomizer is loaded with %s THEN its global setup is the built module next to it',
      async (_name, nodeArgs, specifier): Promise<void> => {
        // Node resolves links in a module's own path, and the temp dir is one on macOS.
        const setupPath = await realpath(join(outDir, 'vitest-global-setup.js'));

        const { stdout } = await execFileAsync(process.execPath, [...nodeArgs, specifier], { cwd: outDir });

        expect(stdout).toBe(setupPath);
      }
    );

    describe('WHEN schema.json is read', (): void => {
      let schema: unknown;

      beforeAll(async (): Promise<void> => {
        const text = await readFile(join(outDir, 'schema.json'), 'utf8');

        schema = JSON.parse(text);
      });

      it('THEN it describes the task field', (): void => {
        expect(schema).toHaveProperty(['properties', 'task', 'type'], 'string');
      });

      it('THEN the runner defaults to playwright', (): void => {
        expect(schema).toHaveProperty(['properties', 'runner', 'default'], 'playwright');
      });

      it('THEN it describes the vitestConfig field', (): void => {
        expect(schema).toHaveProperty(['properties', 'vitestConfig', 'description']);
      });

      it('THEN snapshotGlobs has no single default, and its description names the one of vitest', (): void => {
        const description: unknown = expect.stringContaining('__snapshots__');

        expect(schema).not.toHaveProperty(['properties', 'snapshotGlobs', 'default']);
        expect(schema).toHaveProperty(['properties', 'snapshotGlobs', 'description'], description);
      });
    });

    it('WHEN cli.js is read THEN it starts with a node shebang', async (): Promise<void> => {
      const cli = await readFile(join(outDir, 'cli.js'), 'utf8');

      expect(cli.startsWith('#!/usr/bin/env node\n')).toBe(true);
    });

    it('WHEN README.md is read THEN it is the package README, not the workspace one', async (): Promise<void> => {
      const published = await readFile(join(outDir, 'README.md'), 'utf8');
      const packageReadme = await readFile(join(packageRoot, 'README.md'), 'utf8');

      expect(published).toBe(packageReadme);
    });

    it('WHEN AGENTS.md is read THEN it is the package guide for agents, not the workspace one', async (): Promise<void> => {
      const published = await readFile(join(outDir, 'AGENTS.md'), 'utf8');
      const packageGuide = await readFile(join(packageRoot, 'AGENTS.md'), 'utf8');

      expect(published).toBe(packageGuide);
    });
  });
});
