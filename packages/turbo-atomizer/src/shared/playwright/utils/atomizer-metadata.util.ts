import type { PlaywrightTestConfig, PlaywrightTestProject, ReporterDescription } from '@playwright/test';

import { ATOMIZER_METADATA_VERSION } from '../../atomizer/common/atomizer.const.ts';
import type { AtomizerMetadata, WebServerFact } from '../../atomizer/common/atomizer.type.ts';
import { toWebServerFact } from '../../atomizer/utils/web-server-fact.util.ts';

type ReporterPair = [string, unknown];

type ReporterConfig = PlaywrightTestConfig['reporter'];

type WebServerConfig = PlaywrightTestConfig['webServer'];

const toReporterPair = (reporter: ReporterDescription): ReporterPair => {
  const options: unknown = reporter.at(1) ?? {};
  const pair: ReporterPair = [reporter[0], options];

  return pair;
};

const toReporterPairs = (reporter: ReporterConfig, ciDefault: boolean): ReporterPair[] => {
  if (reporter === undefined) {
    const name = ciDefault ? 'dot' : 'list';
    const defaults: ReporterPair[] = [[name, {}]];

    return defaults;
  }

  if (typeof reporter === 'string') {
    const single: ReporterPair[] = [[reporter, {}]];

    return single;
  }

  return reporter.map(toReporterPair);
};

const toWebServerFacts = (webServer: WebServerConfig): WebServerFact[] => {
  if (webServer === undefined) return [];

  if (Array.isArray(webServer)) return webServer.map(toWebServerFact);

  const fact = toWebServerFact(webServer);

  return [fact];
};

const referencedProjects = (project: PlaywrightTestProject): string[] => {
  const dependencies = project.dependencies ?? [];

  if (project.teardown === undefined) return dependencies;

  return [...dependencies, project.teardown];
};

const toSetupProjects = (projects: PlaywrightTestProject[]): string[] => {
  const names = new Set(projects.flatMap(referencedProjects));

  const uniqueNames = [...names];

  return uniqueNames.sort();
};

const snapshotDirOf = (project: PlaywrightTestProject): string | null => project.snapshotDir ?? null;

const snapshotPathTemplateOf = (project: PlaywrightTestProject): string | null => project.snapshotPathTemplate ?? null;

/** The config facts `playwright test --list` does not report; `ciDefault` picks the reporter Playwright uses when none is set. */
export const describeConfig = (
  config: PlaywrightTestConfig,
  ciDefault: boolean,
  serverEnv?: Record<string, string>
): AtomizerMetadata => {
  const projects = config.projects ?? [];
  const projectSnapshotDirs = projects.map(snapshotDirOf);
  const projectSnapshotPathTemplates = projects.map(snapshotPathTemplateOf);
  const snapshotDirs = [config.snapshotDir ?? null, ...projectSnapshotDirs];
  const snapshotPathTemplates = [config.snapshotPathTemplate ?? null, ...projectSnapshotPathTemplates];
  const metadata: AtomizerMetadata = {
    reporters: toReporterPairs(config.reporter, ciDefault),
    setupProjects: toSetupProjects(projects),
    snapshotDirs,
    snapshotPathTemplates,
    version: ATOMIZER_METADATA_VERSION,
    webServers: toWebServerFacts(config.webServer)
  };

  if (serverEnv === undefined) return metadata;

  const withServerEnv: AtomizerMetadata = { ...metadata, serverEnv };

  return withServerEnv;
};
