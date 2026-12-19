import { DEFAULT_SERVER_IDLE_MS } from '../../../shared/atomizer/common/atomizer.const.ts';
import type { AtomizerConfig } from '../../../shared/config/common/atomizer-config.type.ts';
import { PLAYWRIGHT_RUNNER_STUB } from '../../../shared/runner/test/stubs/runner.stub.ts';
import type { AtomTaskInput } from '../../common/atom-task.type.ts';

const server = { idleMs: DEFAULT_SERVER_IDLE_MS };
const uncached = { patterns: [] };

export const ATOMIZER_CONFIG_STUB: AtomizerConfig = {
  configFile: 'playwright.config.ts',
  dependsOn: ['^build'],
  env: [],
  extraInputs: [],
  failOnFlaky: false,
  generatedPackage: 'tools/web-e2e-atoms',
  passThroughEnv: [],
  runner: 'playwright',
  server,
  snapshotGlobs: ['**/*-snapshots/**'],
  specGlobs: ['**/*.{e2e,spec,test}.{ts,tsx,js,jsx,mts,cts,mjs,cjs}'],
  task: 'e2e-ci',
  uncached
};

export const ATOM_TASK_INPUT_STUB: AtomTaskInput = {
  carrierSnapshotInput: PLAYWRIGHT_RUNNER_STUB.carrierSnapshotInput,
  closingFlags: [],
  commandFlags: [],
  config: ATOMIZER_CONFIG_STUB,
  configInFile: true,
  listLine: 'login.spec.ts',
  snapshotsShared: false,
  taskPath: 'tests/login.spec.ts'
};
