import { defineConfig } from '@playwright/test';

// Uses the locally installed Chrome (no browser download) and the production build.
export default defineConfig({
  testDir: 'e2e',
  timeout: 900_000,
  workers: 1,
  reporter: 'list',
  expect: { timeout: 15_000 },
  use: {
    actionTimeout: 30_000,
    baseURL: 'http://localhost:4174',
    channel: 'chrome',
    viewport: { width: 1366, height: 768 },
    launchOptions: {
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    },
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4174 --strictPort',
    url: 'http://localhost:4174',
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
