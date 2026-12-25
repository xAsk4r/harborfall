import { defineConfig } from '@playwright/test';

// Pictures for the design docs. Not part of the test suites: run it by hand with
// `npx playwright test -c docs/design/tools [baseline|prototypes]`.
const PORT = Number(process.env['DESIGN_PORT'] ?? 4191);

export default defineConfig({
  testDir: '.',
  timeout: 90_000,
  workers: 6,
  fullyParallel: true,
  reporter: 'line',
  use: {
    // a missing element should fail in seconds, not hang until the test times out
    actionTimeout: 10_000,
    channel: 'chrome',
    baseURL: `http://localhost:${PORT}`,
    launchOptions: { args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization'] },
  },
  webServer: {
    // the dev server, so the prototypes under docs/design are reachable beside the game
    command: `npx vite --port ${PORT} --strictPort`,
    cwd: '../../..',
    url: `http://localhost:${PORT}`,
    // Vite allows one dev server per project: DESIGN_PORT=5173 uses the one already running
    reuseExistingServer: process.env['DESIGN_PORT'] !== undefined,
    timeout: 60_000,
  },
});
