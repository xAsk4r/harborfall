import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME, themeVars } from '../../src/render/theme';

function* walk(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (/\.(ts|css)$/.test(name)) yield p.replaceAll('\\', '/');
  }
}
const files = ['src/ui', 'src/app', 'src/render'].flatMap((d) => [...walk(d)]);
const code = (file: string): string =>
  readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

/** The one home of colours, and the files that paint pictures in code when an image is missing. */
const PAINTERS = [
  'src/render/theme.ts',
  'src/render/textures.ts',
  'src/render/expansionArt.ts',
  'src/render/seaArt.ts',
];
/** Colours that cannot come from the theme, each with its reason. */
const EXCEPTIONS: Readonly<Record<string, number>> = {};
/** Not rebuilt yet: the count may only go down. Empty when Phase 2 ends. */
const PENDING: Readonly<Record<string, number>> = {
  'src/ui/hud.css': 85,
  'src/ui/base.css': 71,
  'src/ui/table/table.css': 30,
  'src/render/scene.ts': 26,
  'src/ui/motion.css': 8,
  'src/render/seaLayer.ts': 8,
  'src/ui/table/screen.ts': 6,
  'src/ui/table/art.ts': 3,
  'src/ui/confetti.ts': 3,
  'src/ui/moments.ts': 2,
  'src/render/juice.ts': 2,
  'src/render/ambient.ts': 1,
};

describe('one source of style', () => {
  it('keeps colour values out of every file but the theme and the painters', () => {
    const found = Object.fromEntries(
      files.flatMap((f) => {
        if (PAINTERS.includes(f)) return [];
        const n = code(f).match(/0x[0-9a-f]{6}\b|#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/gi)?.length ?? 0;
        return n > (EXCEPTIONS[f] ?? 0) + (PENDING[f] ?? 0) ? [[f, n]] : [];
      }),
    );
    expect(found).toEqual({});
  });

  it('uses no CSS variable that nobody defines', () => {
    const all = files.map((f) => [f, code(f)] as const);
    const known = new Set(Object.keys(themeVars(DEFAULT_THEME)));
    // set in a rule, or by the code as a style property
    for (const [, s] of all)
      for (const m of s.matchAll(/(--[a-z0-9-]+)['"`]?\s*:/gi)) known.add(m[1] as string);
    const missing = all.flatMap(([f, s]) =>
      [...s.matchAll(/var\((--[a-z0-9-]+)\s*([,)])/gi)].flatMap((m) =>
        known.has(m[1] as string) || m[2] === ',' ? [] : [`${f} ${m[1]}`],
      ),
    );
    expect(missing).toEqual([]);
  });
});
