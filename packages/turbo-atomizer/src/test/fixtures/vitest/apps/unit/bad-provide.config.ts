import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { provide: { 'turbo-atomizer': { webServers: 'no' } } } });
