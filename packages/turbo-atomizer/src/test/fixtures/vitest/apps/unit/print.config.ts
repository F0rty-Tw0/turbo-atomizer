import { defineConfig } from 'vitest/config';

console.log('noise');
setInterval(() => {}, 1000);

export default defineConfig({ test: { include: ['src/**/*.spec.ts'] } });
