/* eslint-disable local/no-unused-exports -- vitest loads this module by path through test.globalSetup */
import { dirname } from 'node:path';

import type { TestProject } from 'vitest/node';

import { getAtomizerEnv } from './config/atomizer-env.schema.ts';
import { startPlainServers } from './server/domain-logic/plain-run.ts';
import { ATOMIZER_METADATA_KEY } from './shared/atomizer/common/atomizer.const.ts';
import { vitestProvidedSchema } from './shared/vitest/common/vitest-provided.schema.ts';

/** Where a relative `cwd` starts, as in a file task; a config given without a file has only its root. */
const configDirOf = (project: TestProject): string => {
  const { configFile } = project.vite.config;

  if (configFile === undefined) return project.config.root;

  return dirname(configFile);
};

/**
 * The `globalSetup` module that `withAtomizer` adds to a vitest config. Internal. A plain vitest run starts its web servers
 * here and stops them in the returned teardown. In a file task `exec` has leased them already, so it does nothing.
 */
const setup = async (project: TestProject): Promise<(() => Promise<void>) | undefined> => {
  if (getAtomizerEnv().active) return undefined;

  const raw: unknown = Reflect.get(project.config.provide, ATOMIZER_METADATA_KEY);
  const { webServers } = vitestProvidedSchema.parse(raw);

  return startPlainServers(webServers, configDirOf(project));
};

export default setup;
