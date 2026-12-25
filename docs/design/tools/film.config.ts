import { defineConfig } from '@playwright/test';

// Contact sheets of every movement: `npx playwright test -c docs/design/tools/film.config.ts`.
// They come from the built game, one page at a time, on the real graphics card.
const PORT = Number(process.env['FILM_PORT'] ?? 4192);

export default defineConfig({
  testDir: '.',
  testMatch: 'motion.spec.ts',
  timeout: 90_000,
  workers: 1,
  reporter: 'line',
  use: {
    actionTimeout: 10_000,
    channel: 'chrome',
    baseURL: `http://localhost:${PORT}`,
    launchOptions: { args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization'] },
  },
  webServer: {
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    cwd: '../../..',
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
