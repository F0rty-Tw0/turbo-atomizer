import { withAtomizer } from 'turbo-atomizer/vitest';
import { defineConfig } from 'vitest/config';

const url = 'http://127.0.0.1:__ATOMIZER_E2E_PORT_1__';

export default withAtomizer(
  defineConfig({
    test: {
      globalSetup: ['./support/open-timer.ts'],
      provide: { appUrl: url },
      reporters: ['default', ['json', { outputFile: 'merged-report/report.json' }]],
      teardownTimeout: 1_000,
      testTimeout: 130_000,
      projects: [
        { extends: true, test: { name: 'main', include: ['src/**/*.spec.ts', 'foo/**/*.spec.ts'] } },
        { extends: true, test: { name: 'side', include: ['side/**/*.spec.ts'] } }
      ]
    }
  }),
  { webServer: { command: 'node ../web/server.js __ATOMIZER_E2E_PORT_1__', url } }
);
