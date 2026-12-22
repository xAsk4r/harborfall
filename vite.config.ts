import { defineConfig } from 'vitest/config';

export default defineConfig({
  // relative paths so dist/ works from any folder of a static host
  base: './',
  // top-level await in src/app/main.ts
  build: { target: 'es2022' },
  test: {
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/engine/**/*.ts'],
      exclude: ['src/engine/index.ts', 'src/engine/types.ts'],
      thresholds: {
        lines: 90,
        'src/engine/expansion/**': { lines: 90 },
        'src/engine/sea/**': { lines: 90 },
      },
    },
  },
});
