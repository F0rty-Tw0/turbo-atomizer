import { TEST_PACKAGE_DIR } from '../common/fixture-workspace.const.ts';
import type { FixtureWorkspace } from '../common/fixture-workspace.type.ts';

const SERVER_LOG = `${TEST_PACKAGE_DIR}/.atomizer/server.log`;

const labelledLog = async (workspace: FixtureWorkspace, path: string): Promise<string> => {
  const text = await workspace.read(path).catch((): string => '(no such file)');

  return `${path}:\n${text}`;
};

/** What the last two supervisors and their web servers printed, for assertion messages: it explains a server that crashed or was killed. */
export const serverLogOf = async (workspace: FixtureWorkspace): Promise<string> => {
  const previous = await labelledLog(workspace, `${SERVER_LOG}.1`);
  const current = await labelledLog(workspace, SERVER_LOG);

  return `${previous}\n${current}`;
};
