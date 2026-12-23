import type { HarborType, Resource, Terrain } from '../engine';

/** Everything visual that can be reskinned. A new skin is another Theme object. */
export interface Theme {
  /** Hex circumradius in world units. */
  readonly hexRadius: number;
  /** Light comes from this direction (unit-ish vector); shadows fall the other way. */
  readonly light: { readonly x: number; readonly y: number };
  readonly shadow: { readonly color: number; readonly alpha: number; readonly offset: number };
  readonly fontSerif: string;
  readonly fontSans: string;
  readonly sea: {
    readonly deep: number;
    readonly shallow: number;
    readonly crest: number;
    readonly rim: number;
    readonly rimLight: number;
    readonly beach: number;
    /** Open-water colour, grid lines and surf around the island. */
    readonly water: number;
    readonly grid: number;
    readonly surf: number;
  };
  readonly terrain: Readonly<
    Record<
      Terrain,
      {
        readonly base: number;
        readonly light: number;
        readonly dark: number;
        readonly accent: number;
      }
    >
  >;
  readonly token: {
    readonly face: number;
    readonly rim: number;
    readonly ink: number;
    readonly hot: number;
    readonly radius: number;
  };
  readonly resource: Readonly<Record<Resource, { readonly color: number }>>;
  readonly harbor: {
    readonly badge: number;
    readonly ink: number;
    readonly pier: number;
    readonly colors: Readonly<Record<HarborType, number>>;
  };
  readonly players: readonly {
    readonly color: number;
    readonly dark: number;
    readonly light: number;
    readonly pattern: 'plain' | 'stripes' | 'dots' | 'hatch';
    readonly name: string;
  }[];
  readonly robber: { readonly body: number; readonly light: number };
  /** Improvement tracks (expansion): commerce yellow, council blue, academy green. */
  readonly tracks: Readonly<
    Record<
      'commerce' | 'council' | 'academy',
      { readonly color: number; readonly dark: number; readonly light: number }
    >
  >;
  readonly commodity: Readonly<Record<'fabric' | 'ingot' | 'scroll', number>>;
  readonly highlight: { readonly color: number; readonly hover: number };
  readonly dice: { readonly face: number; readonly pip: number; readonly edge: number };
  /** Base durations in ms (scaled to ~0 when reduced motion is on). */
  readonly motion: {
    readonly dice: number;
    readonly card: number;
    readonly cardStagger: number;
    readonly drop: number;
    readonly robber: number;
    /** A producing hex lights up. */
    readonly glow: number;
    /** The board's salute to the winner. */
    readonly win: number;
  };
}

export const DEFAULT_THEME: Theme = {
  hexRadius: 100,
  light: { x: -1, y: -1 },
  shadow: { color: 0x1a0f08, alpha: 0.32, offset: 5 },
  // lining figures matter for token legibility; Georgia's old-style numerals bob up and down
  fontSerif: "'Palatino Linotype', 'Book Antiqua', Palatino, 'Times New Roman', serif",
  fontSans: "system-ui, 'Segoe UI', Roboto, sans-serif",
  sea: {
    deep: 0x1f5f73,
    shallow: 0x3f8fa0,
    crest: 0xf3ead2,
    rim: 0x5a3a22,
    rimLight: 0x9a6a40,
    beach: 0xe8d29a,
    water: 0x4787a6,
    grid: 0x17384f,
    surf: 0x8fc9cc,
  },
  terrain: {
    forest: { base: 0x3f7a3a, light: 0x5f9a4c, dark: 0x2a5427, accent: 0x6b4a2a },
    pasture: { base: 0x8fc75a, light: 0xb2dc7c, dark: 0x6a9f3e, accent: 0xf4efe0 },
    fields: { base: 0xe3b745, light: 0xf2d27a, dark: 0xb98d2a, accent: 0x9c6f1c },
    hills: { base: 0xc0643a, light: 0xdc8a5c, dark: 0x8f4526, accent: 0xe9c8a8 },
    mountains: { base: 0x8a8f99, light: 0xb3b7bf, dark: 0x5d626b, accent: 0xf7f9fb },
    // sea module (drawn properly in Phase 13)
    sea: { base: 0x1f5f8b, light: 0x3a7fae, dark: 0x154563, accent: 0x9ad0ec },
    gold: { base: 0xd9a520, light: 0xf2c94c, dark: 0x9c7412, accent: 0xfff0b3 },
    unknown: { base: 0x7d8a93, light: 0x9aa7b0, dark: 0x5b6770, accent: 0xd5dde2 },
    desert: { base: 0xdcc48e, light: 0xeedcae, dark: 0xb89d63, accent: 0x5f8a4a },
  },
  token: { face: 0xf4ead2, rim: 0xb9a57c, ink: 0x2b2118, hot: 0xb3261e, radius: 0.3 },
  resource: {
    wood: { color: 0x3f7a3a },
    brick: { color: 0xc0643a },
    wool: { color: 0x8fc75a },
    grain: { color: 0xe3b745 },
    ore: { color: 0x8a8f99 },
  },
  harbor: {
    badge: 0xf4ead2,
    ink: 0x2b2118,
    pier: 0x8a5a36,
    colors: {
      generic: 0xf4ead2,
      wood: 0x3f7a3a,
      brick: 0xc0643a,
      wool: 0x8fc75a,
      grain: 0xe3b745,
      ore: 0x8a8f99,
    },
  },
  players: [
    // matched to the piece art; each seat also has a pattern and an emblem (● ▲ ■ ◆)
    { color: 0x3b6ea5, dark: 0x274b73, light: 0x6f9bcb, pattern: 'plain', name: 'Blue' },
    { color: 0xe0a82e, dark: 0x9c7014, light: 0xf2c96a, pattern: 'stripes', name: 'Yellow' },
    { color: 0x4c8c3b, dark: 0x316127, light: 0x7eb66a, pattern: 'dots', name: 'Green' },
    { color: 0xc4453b, dark: 0x8a2b24, light: 0xe07b70, pattern: 'hatch', name: 'Red' },
  ],
  robber: { body: 0x2e2a2a, light: 0x6a6262 },
  tracks: {
    commerce: { color: 0xd9a521, dark: 0x9a7210, light: 0xf0cc62 },
    council: { color: 0x2f6fb5, dark: 0x1d4a7c, light: 0x6aa0dc },
    academy: { color: 0x3f9a4a, dark: 0x276a30, light: 0x76c27f },
  },
  commodity: { fabric: 0xb98fd0, ingot: 0x9aa3ad, scroll: 0xe9dcb4 },
  highlight: { color: 0xffd34d, hover: 0xfff3b0 },
  dice: { face: 0xfbf6ea, pip: 0x2b2118, edge: 0xcfc3a6 },
  motion: { dice: 1000, card: 650, cardStagger: 90, drop: 480, robber: 820, glow: 1100, win: 1150 },
};

/** CSS hex string for a theme color (used by the HTML HUD). */
export const css = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
