import { defineConfig } from 'vitest/config';

const throwingReporter = {
  onTestRunEnd(): void {
    throw new Error('boom reporter');
  }
};

export default defineConfig({
  test: { globalSetup: ['./teardown.ts'], include: ['src/pass.spec.ts'], reporters: ['default', throwingReporter] }
});
