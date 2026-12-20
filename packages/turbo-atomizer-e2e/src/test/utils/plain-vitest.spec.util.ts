import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { TEST_PACKAGE_DIR } from '../common/fixture-workspace.const.ts';
import type { CommandEnv, RunningCommand } from '../common/fixture-workspace.type.ts';
import { commandEnv, runningCommandOf } from './workspace-command.spec.util.ts';

/** The entry of the vitest that the test package itself resolves, wherever the package manager put it. */
const vitestEntryOf = (packageDir: string): string => {
  const manifestPath = createRequire(join(packageDir, 'package.json')).resolve('vitest/package.json');

  return join(dirname(manifestPath), 'vitest.mjs');
};

/** Starts the fixture's own vitest with process.execPath and no shell, so a signal to `pid` reaches vitest itself. */
export const startPlainVitest = (root: string, args: string[], overrides: CommandEnv = {}): RunningCommand => {
  const packageDir = join(root, TEST_PACKAGE_DIR);
  const env = commandEnv(root, overrides);
  const child = spawn(process.execPath, [vitestEntryOf(packageDir), ...args], {
    cwd: packageDir,
    env,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  return runningCommandOf(child, root);
};
