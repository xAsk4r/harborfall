import { defineConfig } from 'vitest/config';
import { DEFAULT_THEME, themeCss } from './src/render/theme.ts';

export default defineConfig({
  // relative paths so dist/ works from any folder of a static host
  base: './',
  plugins: [
    {
      // colours, type and spacing come from the theme, and must be there before the first paint
      name: 'theme-variables',
      transformIndexHtml: () => [
        {
          tag: 'meta',
          attrs: { name: 'theme-color', content: DEFAULT_THEME.ui['sea'] },
          injectTo: 'head',
        },
        { tag: 'style', children: themeCss(DEFAULT_THEME), injectTo: 'head-prepend' },
      ],
    },
  ],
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
