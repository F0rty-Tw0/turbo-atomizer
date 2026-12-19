import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { globalSetup: ['./open-timer.ts'], include: ['src/pass.spec.ts'], teardownTimeout: 1000 }
});
