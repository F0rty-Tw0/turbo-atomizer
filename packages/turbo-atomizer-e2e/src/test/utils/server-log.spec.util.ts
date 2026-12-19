import { TEST_PACKAGE_DIR } from '../common/fixture-workspace.const.ts';
import type { FixtureWorkspace } from '../common/fixture-workspace.type.ts';

const SERVER_LOG = `${TEST_PACKAGE_DIR}/.atomizer/server.log`;

const noServerLog = (): string => `no ${SERVER_LOG}`;

/** What the last two supervisors and their web servers printed, for assertion messages: it explains a server that crashed or was killed. */
export const serverLogOf = async (workspace: FixtureWorkspace): Promise<string> => {
  const current = await workspace.read(SERVER_LOG).catch(noServerLog);
  const previous = await workspace.read(`${SERVER_LOG}.1`).catch(noServerLog);

  return `${previous}\n${current}`;
};
