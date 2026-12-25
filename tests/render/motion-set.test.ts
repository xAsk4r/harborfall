import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME, themeVars } from '../../src/render/theme';

const { ms, ease, go } = DEFAULT_THEME.motion;
const vars = themeVars(DEFAULT_THEME);

function* walk(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (/\.(ts|css)$/.test(name)) yield p.replaceAll('\\', '/');
  }
}
const code = (file: string): string =>
  readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
const found = (files: readonly string[], raw: RegExp): string[] =>
  files.flatMap((f) => (code(f).match(raw) ?? []).map((m) => `${f}: ${m.trim()}`));

describe('the motion set', () => {
  it('gives the page every time, curve and distance under the same name', () => {
    for (const [k, n] of Object.entries(ms)) expect(vars[`--ms-${k}`]).toBe(`${n}ms`);
    for (const [k, n] of Object.entries(go)) expect(vars[`--go-${k}`]).toBe(`${n}px`);
    for (const k of Object.keys(ease)) expect(vars[`--ease-${k}`]).toMatch(/^linear\(0, .+, 1\)$/);
  });

  it('starts and ends every curve at rest, and only things that settle overshoot', () => {
    for (const [name, f] of Object.entries(ease)) {
      expect(f(0)).toBeCloseTo(0);
      expect(f(1)).toBeCloseTo(1);
      const top = Math.max(...Array.from({ length: 101 }, (_, i) => f(i / 100)));
      if (name === 'settle') {
        // one small bounce: heavy things do not wobble
        expect(top).toBeGreaterThan(1.02);
        expect(top).toBeLessThan(1.09);
      } else expect(top).toBeLessThanOrEqual(1 + 1e-9);
    }
  });

  it('keeps the promises of docs/ANIMATIONS.md about time', () => {
    // moving between screens, sheets and dialogs never feels slow, and never flickers
    for (const k of [
      'leave',
      'fade',
      'sheet',
      'line',
      'slide',
      'dialog',
      'flip',
      'screen',
    ] as const) {
      expect(ms[k]).toBeGreaterThanOrEqual(150);
      expect(ms[k]).toBeLessThanOrEqual(400);
    }
    // the opening of a game is the only wait besides the win, and it is short
    expect(ms.open).toBeLessThanOrEqual(1600);
    // both modes throw the same dice; a throw never takes longer than in Phase 1
    expect(ms.dice + ms.land + ms.read).toBeLessThanOrEqual(1590);
    // around a table everybody gets time to read them, before the window opens
    expect([ms.dice, ms.readTable]).toEqual([1000, 900]);
    expect(ms.home).toBeLessThan(ms.readTable);
  });

  it('is the only place with such numbers', () => {
    const css = [...walk('src/ui')].filter((f) => f.endsWith('.css'));
    // a time or a curve written by hand in a style
    expect(found(css, /(?<![\w-])\d*\.?\d+m?s\b|cubic-bezier\(|\bease(-in|-out)?\b(?!-)/g)).toEqual(
      [],
    );
    const ts = ['src/ui', 'src/app', 'src/render'].flatMap((d) => [...walk(d)]);
    const calls =
      /(?:motionMs|\.wait|\.run|sleep)\(\s*\d+|duration: *\d+|easing: *'[a-z]|\blife: *\d+|setTimeout\([^;]*, *[1-9]\d*\)/g;
    expect(
      found(
        ts.filter((f) => f.endsWith('.ts')),
        calls,
      ),
    ).toEqual([]);
  });
});
