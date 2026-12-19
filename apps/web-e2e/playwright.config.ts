import { defineConfig } from '@playwright/test';
import { withAtomizer } from 'turbo-atomizer/playwright';

export default withAtomizer(
  defineConfig({
    testDir: './tests',
    reporter: [['list'], ['html', { open: 'never' }]],
    use: { baseURL: 'http://localhost:4173' },
    webServer: { command: 'node ../web/server.js', url: 'http://localhost:4173' }
  })
);
