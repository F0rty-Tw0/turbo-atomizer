import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    coverage: { enabled: true },
    outputFile: { json: 'root.json' },
    passWithNoTests: true,
    projects: [
      {
        extends: true,
        test: { name: 'one', include: ['src/**/*.spec.ts', 'foo/**/*.spec.ts'], exclude: ['src/outside.spec.ts'] }
      },
      { extends: true, test: { name: 'two', include: ['src/skipped.spec.ts'] } }
    ],
    reporters: ['default', 'json', ['junit', { outputFile: 'own.xml' }]]
  }
});
