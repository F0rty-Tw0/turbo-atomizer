import { defineConfig } from 'vitest/config';

const include = ['src/pass.spec.ts'];

export default defineConfig({
  test: { include, reporters: ['default', 'json'], typecheck: { enabled: true, include } }
});
