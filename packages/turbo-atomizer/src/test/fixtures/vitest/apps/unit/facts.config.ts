import { defineConfig } from 'vitest/config';

class SlowReporter {}

export default defineConfig(async () => {
  process.env.FROM_CONFIG = 'yes';

  return {
    test: {
      coverage: { enabled: true },
      include: ['src/pass.spec.ts'],
      provide: { 'turbo-atomizer': { webServers: [{ command: 'serve', url: 'http://localhost:1' }] } },
      reporters: ['dot', new SlowReporter()],
      resolveSnapshotPath: (testPath, extension) => `${testPath}${extension}`,
      typecheck: { enabled: true, include: ['src/**/*.test-d.ts'] }
    }
  };
});
