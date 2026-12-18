import { execFileSync, spawnSync } from 'node:child_process';
import type { SpawnSyncReturns } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { fixtureDirectory } from './fixture-directory.spec.util.ts';
import type { ReleaseBump } from '../../common/release.type.ts';
import type { ReleaseScenario } from '../common/release-scenario.type.ts';

type Git = (...args: string[]) => string;

const CHANGELOG = 'packages/turbo-atomizer/CHANGELOG.md';

const FEATURE_FILE = 'packages/turbo-atomizer/feature.js';

const repository = resolve(import.meta.dirname, '../../../..');

const gitIn = (workspace: string): Git => {
  return (...args: string[]): string => {
    const output = execFileSync('git', args, { cwd: workspace, encoding: 'utf8' });

    return output.trim();
  };
};

/**
 * The fixture, committed with signing off. The changelog is the fixture's, because the real one
 * loses its `(unreleased)` heading once 0.1.0 ships.
 */
const createWorkspace = (workspace: string, git: Git): void => {
  const fixture = fixtureDirectory('release-workspace');

  cpSync(fixture, workspace, { recursive: true });
  git('init', '--quiet');
  git('config', 'user.name', 'Release Scenario');
  git('config', 'user.email', 'release-scenario@example.com');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'tag.gpgsign', 'false');
  git('add', '--all');
  git('commit', '--quiet', '--message', 'chore: initial workspace');
};

const readVersion = (workspace: string): string => {
  const text = readFileSync(join(workspace, 'packages/turbo-atomizer/package.json'), 'utf8');
  const manifest: unknown = JSON.parse(text);
  const hasVersion = typeof manifest === 'object' && manifest !== null && 'version' in manifest;

  if (!hasVersion) return '';

  return String(manifest.version);
};

const readOutput = (outputFile: string): string => {
  const hasOutput = existsSync(outputFile);

  if (!hasOutput) return '';

  return readFileSync(outputFile, 'utf8');
};

/**
 * A temp workspace with an unreleased `turbo-atomizer` at 0.0.0 and a git repository with no
 * release tags whose last commit is a `feat:` in the package, so a first release has a commit
 * subject it must keep out of the curated changelog. `GITHUB_OUTPUT` points outside the workspace,
 * so the checkout stays clean.
 */
export const createReleaseScenario = (): ReleaseScenario => {
  const script = join(repository, 'tools/src/release.ts');
  const root = mkdtempSync(join(tmpdir(), 'release-scenario-'));
  const workspace = join(root, 'workspace');
  const outputFile = join(root, 'github-output');
  const scenarioEnv = Object.fromEntries([['GITHUB_OUTPUT', outputFile]]);
  const env = { ...process.env, ...scenarioEnv };
  const git = gitIn(workspace);

  const commit = (subject: string, file = FEATURE_FILE, body = ''): void => {
    appendFileSync(join(workspace, file), `// ${subject}\n`);
    git('add', file);
    git('commit', '--quiet', '--message', subject, '--message', body);
  };
  const run = (...args: string[]): SpawnSyncReturns<string> => {
    return spawnSync(process.execPath, [script, ...args], { cwd: workspace, encoding: 'utf8', env, timeout: 120_000 });
  };
  const release = (bump: ReleaseBump): void => {
    const result = run('prepare', bump);

    if (result.status !== 0) throw new Error(`release prepare ${bump} exited ${String(result.status)}: ${result.stderr}`);
  };
  const changelog = (): string => readFileSync(join(workspace, CHANGELOG), 'utf8');
  const githubOutput = (): string => readOutput(outputFile);
  const tags = (): string[] => {
    const listing = git('tag', '--list');
    const lines = listing.split('\n');

    return lines.filter(Boolean);
  };
  const version = (): string => readVersion(workspace);
  const dispose = (): void => rmSync(root, { force: true, recursive: true });
  const scenario: ReleaseScenario = { changelog, commit, dispose, githubOutput, release, run, tags, version };

  createWorkspace(workspace, git);
  commit('feat: ship the scenario feature');

  return scenario;
};
