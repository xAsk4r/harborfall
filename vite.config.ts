import type { HtmlTagDescriptor, Rollup } from 'vite';
import { defineConfig } from 'vitest/config';
import { GAME_TITLE } from './src/config.ts';
import { DEFAULT_THEME, themeCss } from './src/render/theme.ts';

/** The first words of the menu are written in these; the page must not find them after its script. */
const FIRST_FONTS = /(?:rakkas-(?:arabic|latin)-400|tajawal-arabic-500)-normal.*\.woff2$/;
/** Ways to draw that Pixi takes only when WebGL is missing. */
const SPARE = /WebGPU|CanvasRenderer/;

/**
 * Runs in the page: fetches files at the lowest priority once the menu has come to rest. Right at
 * `load` they would share the line with the first painting of the title.
 */
const REST_MS = 3000;
const whenIdle = `(files) => addEventListener('load', () => setTimeout(() => {
  for (const f of files) {
    const l = document.createElement('link');
    l.rel = 'prefetch';
    if (f.endsWith('.js')) l.crossOrigin = '';
    l.href = './' + f;
    document.head.append(l);
  }
}, ${REST_MS}))`;

/**
 * What the page asks for early. The fonts of the menu come at once. The files of a table come when
 * nothing else is wanted, while somebody reads the menu, so that the table opens without a wait.
 */
function early(bundle: Rollup.OutputBundle): HtmlTagDescriptor[] {
  const link = (file: string, attrs: Record<string, string | boolean>): HtmlTagDescriptor => ({
    tag: 'link',
    attrs: { ...attrs, href: `./${file}` },
    injectTo: 'head',
  });
  const files = Object.values(bundle);
  const table = new Set<string>();
  const add = (name: string): void => {
    const c = bundle[name];
    if (c?.type !== 'chunk' || c.isEntry || table.has(name) || SPARE.test(name)) return;
    table.add(name);
    for (const css of c.viteMetadata?.importedCss ?? []) table.add(css);
    [...c.imports, ...c.dynamicImports].forEach(add);
  };
  for (const f of files)
    if (f.type === 'chunk' && f.facadeModuleId?.endsWith('src/app/table.ts')) add(f.fileName);
  // the pieces of a fifth and a sixth player
  for (const f of files) if (/guests.*\.webp$/.test(f.fileName)) table.add(f.fileName);
  return [
    ...files
      .filter((f) => FIRST_FONTS.test(f.fileName))
      .map((f) =>
        link(f.fileName, { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: true }),
      ),
    { tag: 'script', children: `(${whenIdle})(${JSON.stringify([...table])})`, injectTo: 'body' },
  ];
}

export default defineConfig({
  // relative paths so dist/ works from any folder of a static host
  base: './',
  plugins: [
    {
      name: 'game-title',
      transformIndexHtml: (html) => html.replace('%GAME_TITLE%', GAME_TITLE),
    },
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
    {
      name: 'early-files',
      transformIndexHtml: {
        order: 'post',
        handler: (_html, { bundle }) => (bundle ? early(bundle) : []),
      },
    },
  ],
  // top-level await in src/app/main.ts
  build: {
    target: 'es2022',
    // a painting inside the script would hold up the menu, which shows none of the small ones
    assetsInlineLimit: (file) => (file.endsWith('.webp') ? false : undefined),
  },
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
