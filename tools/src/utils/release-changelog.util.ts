import type { ReleaseCommit } from '../common/release.type.ts';

type ChangelogGroup = {
  readonly commits: ReleaseCommit[];
  readonly title: string;
};

type ChangelogGroupType = {
  readonly title: string;
  readonly type: string;
};

const CONVENTIONAL_SUBJECT = /^(?<type>\w+)(?:\((?<scope>[^()]+)\))?(?<bang>!)?: (?<description>.+)$/;

const BREAKING_BODY_LINE = /^BREAKING[ -]CHANGE:/m;

const BREAKING_TITLE = '⚠️ Breaking Changes';

const BUMP_ONLY_BODY = 'This was a version bump only, there were no code changes.';

const GROUP_TYPES: ChangelogGroupType[] = [
  { title: '🚀 Features', type: 'feat' },
  { title: '🩹 Fixes', type: 'fix' },
  { title: '🔥 Performance', type: 'perf' }
];

const commitLine = (commit: ReleaseCommit): string => {
  if (commit.scope === null) return `- ${commit.description}`;

  return `- **${commit.scope}:** ${commit.description}`;
};

const renderGroup = (group: ChangelogGroup): string => {
  const lines = group.commits.map(commitLine);
  const groupLines = [`### ${group.title}`, '', ...lines];

  return groupLines.join('\n');
};

const typeGroup = (groupType: ChangelogGroupType, commits: ReleaseCommit[]): ChangelogGroup => {
  const typeCommits = commits.filter((commit): boolean => commit.type === groupType.type);
  const group: ChangelogGroup = { commits: typeCommits, title: groupType.title };

  return group;
};

const hasCommits = (group: ChangelogGroup): boolean => group.commits.length > 0;

export const parseCommit = (subject: string, body: string): ReleaseCommit | null => {
  const groups = CONVENTIONAL_SUBJECT.exec(subject)?.groups;

  if (!groups) return null;

  const isBang = groups['bang'] === '!';
  const hasBreakingLine = BREAKING_BODY_LINE.test(body);
  const commit: ReleaseCommit = {
    breaking: isBang || hasBreakingLine,
    description: groups['description'] ?? '',
    scope: groups['scope'] ?? null,
    type: groups['type'] ?? ''
  };

  return commit;
};

export const renderChangelogSection = (version: string, date: string, commits: ReleaseCommit[]): string => {
  const heading = `## ${version} (${date})`;
  const breakingCommits = commits.filter((commit): boolean => commit.breaking);
  const breakingGroup: ChangelogGroup = { commits: breakingCommits, title: BREAKING_TITLE };
  const typeGroups = GROUP_TYPES.map((groupType): ChangelogGroup => typeGroup(groupType, commits));
  const candidateGroups = [breakingGroup, ...typeGroups];
  const groups = candidateGroups.filter(hasCommits);

  if (groups.length === 0) return `${heading}\n\n${BUMP_ONLY_BODY}\n`;

  const renderedGroups = groups.map(renderGroup);

  return `${heading}\n\n${renderedGroups.join('\n\n')}\n`;
};
