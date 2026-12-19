import { describe, expect, it } from 'vitest';
import type { ConfigEnv, ViteUserConfig, ViteUserConfigExport } from 'vitest/config';

import { applyVitestAtomizer } from './apply-vitest-atomizer.util.ts';
import type { VitestServerFact } from '../common/vitest-provided.type.ts';

type NamedForm = [string, ViteUserConfigExport];

const SETUP = '/p/setup.js';
const ENV: ConfigEnv = { command: 'serve', mode: 'test' };
const FACT: VitestServerFact = { command: 'node server.js', reuseExistingServer: true };
const TEST = { include: ['a.spec.ts'], testTimeout: 1000 };
const CONFIG: ViteUserConfig = { root: '/p', test: TEST };
const PUBLISHED = { webServers: [FACT] };
const PROVIDED = { 'turbo-atomizer': PUBLISHED };

const FORMS: NamedForm[] = [
  ['an object', CONFIG],
  ['a promise', Promise.resolve(CONFIG)],
  ['a function', (): ViteUserConfig => CONFIG],
  ['an async function', async (): Promise<ViteUserConfig> => Promise.resolve(CONFIG)]
];

const resolveConfig = async (config: ViteUserConfigExport): Promise<ViteUserConfig> => {
  if (typeof config === 'function') return config(ENV);

  return config;
};

/** What a config function returns, without waiting for it. */
const callConfig = (config: ViteUserConfigExport): unknown => {
  if (typeof config !== 'function') return undefined;

  return config(ENV);
};

describe('FEATURE: apply atomizer to a vitest config', (): void => {
  describe('GIVEN a config with web servers', (): void => {
    it.each(FORMS)('WHEN %s is wrapped THEN setup and facts are in it and the rest is kept', async (_name, config): Promise<void> => {
      const test = { ...TEST, globalSetup: [SETUP], provide: PROVIDED };

      const resolved = await resolveConfig(applyVitestAtomizer(config, [FACT], SETUP));

      expect(resolved).toStrictEqual({ root: '/p', test });
    });

    it("WHEN a function is wrapped THEN it gets vite's env", async (): Promise<void> => {
      const byMode = ({ mode }: ConfigEnv): ViteUserConfig => {
        const config: ViteUserConfig = { root: mode };

        return config;
      };

      const resolved = await resolveConfig(applyVitestAtomizer(byMode, [FACT], SETUP));

      expect(resolved.root).toBe('test');
    });

    it('WHEN a synchronous function is wrapped THEN it stays synchronous, so that mergeConfig can take its result', (): void => {
      const wrapped = applyVitestAtomizer((): ViteUserConfig => CONFIG, [FACT], SETUP);
      const test = { ...TEST, globalSetup: [SETUP], provide: PROVIDED };

      const result = callConfig(wrapped);

      expect(result).toStrictEqual({ root: '/p', test });
    });

    it('WHEN the config has no test field THEN it gets one', async (): Promise<void> => {
      const resolved = await resolveConfig(applyVitestAtomizer({}, [FACT], SETUP));

      expect(resolved.test).toStrictEqual({ globalSetup: [SETUP], provide: PROVIDED });
    });

    it("WHEN the user has one globalSetup THEN it runs after this package's", async (): Promise<void> => {
      const test = { globalSetup: './own.ts' };

      const resolved = await resolveConfig(applyVitestAtomizer({ test }, [FACT], SETUP));

      expect(resolved.test?.globalSetup).toStrictEqual([SETUP, './own.ts']);
    });

    it("WHEN the user has several THEN they keep their order after this package's", async (): Promise<void> => {
      const test = { globalSetup: ['./one.ts', './two.ts'] };

      const resolved = await resolveConfig(applyVitestAtomizer({ test }, [FACT], SETUP));

      expect(resolved.test?.globalSetup).toStrictEqual([SETUP, './one.ts', './two.ts']);
    });

    it('WHEN the user provides a value THEN it is kept', async (): Promise<void> => {
      const provide = { own: 1 };
      const test = { provide };

      const resolved = await resolveConfig(applyVitestAtomizer({ test }, [FACT], SETUP));

      expect(resolved.test?.provide).toStrictEqual({ own: 1, ...PROVIDED });
    });

    it('WHEN it is wrapped THEN the input is not changed', (): void => {
      const provide = { own: 1 };
      const test = { globalSetup: ['./own.ts'], provide };
      const config: ViteUserConfig = { test };
      const before = structuredClone(config);

      void applyVitestAtomizer(config, [FACT], SETUP);

      expect(config).toStrictEqual(before);
    });
  });

  describe('GIVEN no web servers', (): void => {
    it.each(FORMS)('WHEN %s is wrapped THEN it comes back as it is', (_name, config): void => {
      const wrapped = applyVitestAtomizer(config, [], SETUP);

      expect(wrapped).toBe(config);
    });
  });
});
