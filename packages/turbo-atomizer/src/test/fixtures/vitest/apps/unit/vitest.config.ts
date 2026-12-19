import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      { extends: true, test: { name: 'one', include: ['src/**/*.spec.ts'] } },
      { extends: true, test: { name: 'two', include: ['src/both.spec.ts'] } }
    ]
  }
});
