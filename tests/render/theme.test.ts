import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME, GAME_SEATS, themeCss, themeVars } from '../../src/render/theme';

const vars = themeVars(DEFAULT_THEME);

const channel = (c: number): number => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string): number => {
  const n = parseInt(hex.slice(1), 16);
  return (
    0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  );
};
const contrast = (a: string, b: string): number => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

describe('theme', () => {
  it('writes the colour roles of DESIGN section 3', () => {
    expect(vars).toMatchObject({
      '--ink': '#2b1b0e',
      '--ink-soft': '#56432a',
      '--paper': '#f1e4c6',
      '--paper-hi': '#fcf5e3',
      '--paper-lo': '#d9c496',
      '--timber': '#7d5232',
      '--timber-edge': '#c08a58',
      '--timber-d': '#3a210f',
      '--cream': '#fff2d2',
      '--brass-hi': '#ffe39a',
      '--brass': '#e3ab3d',
      '--brass-d': '#8a5a14',
      '--good': '#28703d',
      '--bad': '#b3261e',
      '--focus': '#0b57d0',
      '--commerce': '#d99f22',
      '--commerce-d': '#7d5507',
      '--council': '#2f63a5',
      '--council-d': '#1d3f6d',
      '--academy': '#2f7f4a',
      '--academy-d': '#1b5230',
    });
  });

  it('has six seats, each with a colour, a pattern and an emblem of its own', () => {
    const seats = DEFAULT_THEME.players;
    expect(seats).toHaveLength(6);
    expect(GAME_SEATS).toBe(4);
    for (const key of ['color', 'pattern', 'emblem'] as const)
      expect(new Set(seats.map((s) => s[key])).size).toBe(6);
    // the painted pieces are cut in these four colours
    expect(seats.slice(0, 4).map((s) => s.color)).toEqual([0x3b6ea5, 0xe0a82e, 0x4c8c3b, 0xc4453b]);
    expect(vars).toMatchObject({
      '--seat-0-l': '#7fa9d6',
      '--seat-3-d': '#7d2720',
      '--seat-4': '#7a4fa3',
      '--seat-5': '#e9dfc8',
    });
  });

  it('keeps text readable on every ground it stands on', () => {
    const v = (name: string) => vars[`--${name}`] as string;
    for (let i = 0; i < 6; i++)
      expect(contrast(v(`seat-${i}-on`), v(`seat-${i}-f`))).toBeGreaterThanOrEqual(4.5);
    for (const [text, ground] of [
      ['ink', 'paper'],
      ['ink-soft', 'paper'],
      ['cream', 'timber'],
      ['bad', 'paper'],
      ['commerce-d', 'paper-hi'],
      ['council-d', 'paper-hi'],
      ['academy-d', 'paper-hi'],
    ] as const)
      expect(contrast(v(text), v(ground))).toBeGreaterThanOrEqual(4.5);
  });

  it('gives type, spacing, corners and depth as variables', () => {
    expect(vars).toMatchObject({
      '--s4': '4px',
      '--s32': '32px',
      '--r8': '8px',
      '--r12': '12px',
      '--fs-title': '60px',
      '--fs-body': '15px',
    });
    expect(vars['--display']).toContain('Rakkas');
    expect(vars['--text']).toContain('Tajawal');
    for (const level of [1, 2, 3, 4]) expect(vars[`--depth-${level}`]).toMatch(/px/);
    // one rule for the page, ready to be written into index.html
    expect(themeCss(DEFAULT_THEME)).toMatch(/^:root\{--[^}]+\}$/);
  });
});
