import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { runExec } from './exec/domain-logic/exec.ts';
import type { ensureServer } from './server/domain-logic/server-lease.ts';

const SPEC_FILE = 'src/a.spec.ts';
const PACKAGE_DIR = '/pkg';
const CONFIG_FILE = 'the.config.ts';
const SUPERVISOR_PATH = join(import.meta.dirname, 'supervisor.js');

const execModule = vi.hoisted(() => {
  const module = { runExec: vi.fn<typeof runExec>() };

  return module;
});

const leaseModule = vi.hoisted(() => {
  const module = { ensureServer: vi.fn<typeof ensureServer>() };

  return module;
});

vi.mock(import('./exec/domain-logic/exec.ts'), () => execModule);
vi.mock(import('./server/domain-logic/server-lease.ts'), () => leaseModule);

describe('FEATURE: exec entry', (): void => {
  const { argv, exitCode } = process;

  beforeEach((): void => {
    execModule.runExec.mockResolvedValue(0);
    leaseModule.ensureServer.mockResolvedValue({ env: {}, release: vi.fn<() => void>() });
    vi.resetModules();
  });

  afterEach((): void => {
    process.argv = argv;
    process.exitCode = exitCode;
    vi.resetAllMocks();
  });

  describe.each([
    { args: ['--atomizer-runner=vitest'], flag: '--atomizer-runner=vitest', name: 'vitest', supervisorArgs: ['vitest'] },
    { args: [], flag: 'no runner flag', name: 'playwright', supervisorArgs: [] }
  ])('GIVEN a file task with $flag', ({ args, name, supervisorArgs }): void => {
    beforeEach(async (): Promise<void> => {
      process.argv = ['node', SPEC_FILE, SPEC_FILE, ...args];

      await import('./exec.ts');
    });

    it(`WHEN the entry is loaded THEN the file runs with the ${name} runner`, (): void => {
      const [taskArgv, , deps] = execModule.runExec.mock.calls[0] ?? [];

      expect(taskArgv).toStrictEqual([SPEC_FILE, SPEC_FILE, ...args]);
      expect(deps?.runner.name).toBe(name);
    });

    it(`WHEN the file leases its servers THEN the supervisor gets the args for ${name}`, async (): Promise<void> => {
      const [, , deps] = execModule.runExec.mock.calls[0] ?? [];

      await deps?.ensureServer(PACKAGE_DIR, CONFIG_FILE);

      expect(leaseModule.ensureServer).toHaveBeenCalledExactlyOnceWith(PACKAGE_DIR, CONFIG_FILE, SUPERVISOR_PATH, supervisorArgs);
    });
  });
});
