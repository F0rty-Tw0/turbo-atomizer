import { defineConfig } from 'vitest/config';

if (process.env.ATOMIZER_FIXTURE_HOLD === '1') setInterval(() => {}, 1000);

export default defineConfig({
  test: {
    coverage: { enabled: true },
    dangerouslyIgnoreUnhandledErrors: process.env.ATOMIZER_FIXTURE_IGNORE_ERRORS === '1',
    globalSetup: './setup.ts',
    include: ['src/*.spec.ts'],
    reporters: ['blob', ['json', { outputFile: 'reports/merged.json' }]],
    teardownTimeout: 500
  }
});
