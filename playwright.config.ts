import { defineConfig } from '@playwright/test';

// Uses the locally installed Chrome (no browser download) and the production build. A server that is
// already running may belong to another checkout, so it is never reused; E2E_PORT moves ours.
const PORT = Number(process.env['E2E_PORT'] ?? 4174);

export default defineConfig({
  testDir: 'e2e',
  timeout: 900_000,
  workers: 1,
  reporter: 'list',
  expect: { timeout: 15_000 },
  use: {
    actionTimeout: 30_000,
    baseURL: `http://localhost:${PORT}`,
    channel: 'chrome',
    viewport: { width: 1366, height: 768 },
    launchOptions: {
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    },
  },
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
