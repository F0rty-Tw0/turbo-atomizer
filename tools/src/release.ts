import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';

import type { PackageManifest } from './common/build-package.type.ts';
import { PUBLIC_PACKAGES } from './common/public-packages.const.ts';
import type { ReleaseBump, ReleaseCommand, ReleaseCommit } from './common/release.type.ts';
import { readJson } from './read-json.ts';
import { isPackageManifest } from './utils/package-manifest.util.ts';
import { parseCommit, renderChangelogSection } from './utils/release-changelog.util.ts';
import { bumpVersion, latestReleaseTag, readReleaseVersion } from './utils/release-version.util.ts';

type ReleaseChangelog = {
  readonly summary: string;
  readonly text: string;
};

const USAGE = 'Usage: node tools/src/release.ts <plan|prepare> [patch|minor|major]';

const COMMIT_FIELD = '\u001F';

const COMMIT_RECORD = '\u001E';

const git = (...args: string[]): string => {
  const output = execFileSync('git', args, { encoding: 'utf8' });

  return output.trim();
};

const readProject = (): string => {
  const [project] = PUBLIC_PACKAGES;

  if (project === undefined) throw new Error('No public package to release.');

  return project;
};

const PROJECT = readProject();

const PACKAGE_PATH = `packages/${PROJECT}`;

const CHANGELOG_PATH = `${PACKAGE_PATH}/CHANGELOG.md`;

const MANIFEST_PATH = `${PACKAGE_PATH}/package.json`;

const readCommand = (value: string | undefined): ReleaseCommand => {
  if (value === 'plan' || value === 'prepare') return value;

  throw new Error(USAGE);
};

const readBump = (value: string | undefined): ReleaseBump => {
  if (value === undefined) return 'patch';

  if (value === 'patch' || value === 'minor' || value === 'major') return value;

  throw new Error('Expected patch, minor, or major.');
};

const assertCleanCheckout = (): void => {
  const changes = git('status', '--porcelain');

  if (changes) throw new Error('Release preparation requires a clean checkout.');
};

const today = (): string => new Date().toISOString().slice(0, 10);

/** Dates the hand-written `## {version} (unreleased)` entry the way generated entries are dated. */
const datedChangelog = (text: string, version: string): string => {
  const heading = `## ${version} (unreleased)\n`;
  const date = today();
  const hasHeading = text.includes(heading);

  if (!hasHeading)
    throw new Error(
      `The first release ships the curated "${heading.trim()}" entry, but ${CHANGELOG_PATH} has none. Pick the bump that reaches the curated version.`
    );

  return text.replace(heading, `## ${version} (${date})\n`);
};

/** A generated entry would list every commit since the repository began, so the first release ships the curated one as written. */
const curatedChangelog = (previous: string, version: string): ReleaseChangelog => {
  const text = datedChangelog(previous, version);
  const summary = `Changelog: curated ${version} entry in ${CHANGELOG_PATH}\n`;
  const changelog: ReleaseChangelog = { summary, text };

  return changelog;
};

const recordCommit = (record: string): ReleaseCommit | null => {
  const fields = record.trim().split(COMMIT_FIELD);
  const [subject = '', body = ''] = fields;

  return parseCommit(subject, body);
};

const isCommit = (commit: ReleaseCommit | null): commit is ReleaseCommit => commit !== null;

const commitsSince = (tag: string): ReleaseCommit[] => {
  const log = git('log', '--format=%s%x1f%b%x1e', `${tag}..HEAD`, '--', PACKAGE_PATH);
  const records = log.split(COMMIT_RECORD);
  const commits = records.map(recordCommit);

  return commits.filter(isCommit);
};

const generatedChangelog = (previous: string, version: string, tag: string): ReleaseChangelog => {
  const date = today();
  const commits = commitsSince(tag);
  const section = renderChangelogSection(version, date, commits);
  const changelog: ReleaseChangelog = { summary: section, text: `${section}\n${previous}` };

  return changelog;
};

const planChangelog = (version: string, tag: string | null): ReleaseChangelog => {
  const previous = readFileSync(CHANGELOG_PATH, 'utf8');

  if (tag === null) return curatedChangelog(previous, version);

  return generatedChangelog(previous, version, tag);
};

const writeRelease = (manifest: PackageManifest, version: string, changelog: string): void => {
  const nextManifest: PackageManifest = { ...manifest, version };
  const manifestText = JSON.stringify(nextManifest, null, 2);
  const tag = `v${version}`;
  const output = process.env['GITHUB_OUTPUT'];

  writeFileSync(MANIFEST_PATH, `${manifestText}\n`);
  writeFileSync(CHANGELOG_PATH, changelog);
  git('add', MANIFEST_PATH, CHANGELOG_PATH);
  git('commit', '--message', `chore(release): publish ${version}`);
  git('tag', '--annotate', tag, '--message', tag);

  if (output) appendFileSync(output, `version=${version}\n`);
};

/**
 * `plan` previews the next version and changelog without writing. `prepare` bumps the manifest,
 * writes the project CHANGELOG.md, commits, and tags `v{version}` locally; the workflow pushes and
 * publishes. The first release (no `v*` tag yet) bumps from the on-disk version and ships the
 * curated entry; later releases generate theirs from the package's commits since the last tag.
 */
const runRelease = (command: ReleaseCommand, bump: ReleaseBump): void => {
  if (command === 'prepare') assertCleanCheckout();

  const manifest = readJson(MANIFEST_PATH);

  if (!isPackageManifest(manifest)) throw new Error(`${MANIFEST_PATH} is not a package manifest.`);

  const current = readReleaseVersion(manifest.version);
  const version = bumpVersion(current, bump);
  const tagListing = git('tag', '--list', 'v*');
  const tags = tagListing.split('\n');
  const lastTag = latestReleaseTag(tags);
  const changelog = planChangelog(version, lastTag);

  process.stdout.write(`Project: ${PROJECT}\nNext version: ${version}\n${changelog.summary}`);

  if (command === 'prepare') writeRelease(manifest, version, changelog.text);
};

const run = (): void => {
  const rawArgs = process.argv.slice(2);
  const args = rawArgs.filter((argument: string): boolean => argument !== '--');
  const [commandArg, bumpArg, ...extra] = args;

  if (extra.length > 0) throw new Error('Too many release arguments.');

  const command = readCommand(commandArg);
  const bump = readBump(bumpArg);

  runRelease(command, bump);
};

run();
