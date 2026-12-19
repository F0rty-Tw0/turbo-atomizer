import { defineConfig } from 'vitest/config';

// Named vitest.e2e.config.ts so the root vitest `projects` glob does not pick it up.
export default defineConfig({
  test: {
    name: 'turbo-atomizer-e2e',
    root: import.meta.dirname,
    watch: false,
    include: ['src/**/*.spec.ts'],
    exclude: ['**/fixtures/**', '**/tmp/**', '**/node_modules/**'],
    // Every turbo run inside a spec is parallel too, so more workers gain nothing. free-port.spec.util.ts gives each spec file its own ports
    maxWorkers: 2,
    testTimeout: 300_000,
    hookTimeout: 300_000,
    passWithNoTests: false
  }
});
