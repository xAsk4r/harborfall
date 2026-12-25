import type { HarborType, Resource, Terrain } from '../engine';
// with its ending, because vite.config.ts reads this file before the bundler exists
import { MOTION, motionVars, type Motion } from './motion.ts';

/** One of the six players' identities. Colour is never the only sign: pattern and emblem say the same. */
export interface Seat {
  readonly color: number;
  readonly dark: number;
  readonly light: number;
  /** A darker cloth for large areas in the seat colour, and the text that reads on it. */
  readonly cloth: number;
  readonly on: number;
  readonly pattern: 'plain' | 'stripes' | 'dots' | 'hatch' | 'waves' | 'bands';
  readonly emblem: 'circle' | 'triangle' | 'square' | 'diamond' | 'star' | 'chevrons';
  readonly name: string;
}

/**
 * Everything visual that can be reskinned. A new skin is another Theme object. The board renderers
 * read it directly; the page reads the CSS variables that `themeCss` makes of it.
 */
export interface Theme {
  /** Colour roles of the interface by CSS variable name, DESIGN.md section 3. */
  readonly ui: Readonly<Record<string, string>>;
  readonly type: {
    /** Title, large numbers, tokens, primary button. Never below 24 px except count badges. */
    readonly display: string;
    /** Everything else, including names that players type. */
    readonly reading: string;
    /** Steps in px, DESIGN.md section 4. */
    readonly size: Readonly<Record<string, number>>;
  };
  /** Spacing steps and corners in px. */
  readonly space: readonly number[];
  readonly corner: readonly number[];
  /** Shadows by level: 1 floating sheets, 2 buttons and cards, 3 dialogs, 4 toasts and ribbons. */
  readonly depth: readonly string[];
  /** Hex circumradius in world units. */
  readonly hexRadius: number;
  /** Light comes from this direction (unit-ish vector); shadows fall the other way. */
  readonly light: { readonly x: number; readonly y: number };
  readonly shadow: { readonly color: number; readonly alpha: number; readonly offset: number };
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
    /** Dark line under a ship's lane. */
    readonly lane: number;
    /** From the middle of the window to its corners. */
    readonly vignette: readonly [string, string];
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
    readonly rim: number;
    readonly ink: number;
    readonly pier: number;
    readonly colors: Readonly<Record<HarborType, number>>;
  };
  /** Up to six at a table; computer games use the first `GAME_SEATS`. */
  readonly players: readonly Seat[];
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
  /** After a roll: the land that paid keeps a rim, and the rest of the island steps back. */
  readonly rolled: {
    readonly rim: number;
    readonly halo: string;
    readonly fill: string;
    readonly dim: string;
  };
  readonly dice: {
    readonly face: number;
    readonly pip: number;
    readonly edge: number;
    /** The die that opens the city gates. */
    readonly red: { readonly face: number; readonly pip: number; readonly edge: number };
  };
  /** Short-lived lights and marks over the pictures. */
  readonly fx: {
    readonly white: number;
    /** A glint on the water. */
    readonly glint: number;
    /** Tint of a drawn knight that sleeps. */
    readonly asleep: number;
    /** Winner's paper rain, beside the seat's own colours. */
    readonly paper: readonly number[];
  };
  /** Times, curves and distances of everything that moves (motion.ts). */
  readonly motion: Motion;
}

/** Seats in a game against computer players. The pieces of the other two are a file of their own. */
export const GAME_SEATS = 4;

/** The emblems as paths inside a 40-unit square. */
export const EMBLEMS: Readonly<Record<Seat['emblem'], string>> = {
  circle: 'M12 20a8 8 0 1 0 16 0a8 8 0 1 0-16 0z',
  triangle: 'M20 11 29.5 27.5h-19z',
  square: 'M12.5 12.5h15v15h-15z',
  diamond: 'M20 9.5 30.5 20 20 30.5 9.5 20z',
  star: 'm20 9 3.2 7.3 7.9.8-5.9 5.3 1.7 7.8-6.9-4-6.9 4 1.7-7.8-5.9-5.3 7.9-.8z',
  chevrons: 'M9.5 17.5 20 10.5l10.5 7v5L20 15.5l-10.5 7zM9.5 26 20 19l10.5 7v4.5L20 24l-10.5 6.5z',
};

/** CSS hex string for a theme color. */
export const css = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

const INK = 0x2b1b0e;
const CREAM = 0xfff2d2;
const PAPER = 0xf1e4c6;
const PAPER_HI = 0xfcf5e3;
const BRASS = 0xe3ab3d;
const BRASS_HI = 0xffe39a;
const BAD = 0xb3261e;
const DISC = 0xf5ead0;
const DISC_HI = 0xfffaf0;
const DISC_LO = 0xd8c599;
const DISC_RING = 0xc0a673;
const PIER = 0xa06c42;
const LIT = 0xffd766;
const BEACH = 0xecd6a0;
const SIGN_RIM = 0x5b3a1e;
const DIM = 'rgba(20, 44, 58, 0.34)';
const LIT_FILL = 'rgba(255, 226, 130, 0.06)';
const LIT_GLOW = 'rgba(255, 222, 120, 0.6)';
const DIE_FACE = 0xfbf3df;
const DIE_EDGE = 0xb99f72;
const DIE_RED = 0xc4453b;
const DIE_RED_EDGE = 0x7c2117;
const MARK = 0xfff8e6;
const SEA = 0x2f7092;
const TRACKS = {
  commerce: { color: 0xd99f22, dark: 0x7d5507, light: 0xf0c55b },
  council: { color: 0x2f63a5, dark: 0x1d3f6d, light: 0x6c9bd6 },
  academy: { color: 0x2f7f4a, dark: 0x1b5230, light: 0x63b17d },
} as const;

export const DEFAULT_THEME: Theme = {
  ui: {
    ink: css(INK),
    'ink-soft': '#56432a',
    cream: css(CREAM),
    mark: css(MARK),
    // parchment: things to read
    paper: css(PAPER),
    'paper-hi': css(PAPER_HI),
    'paper-lo': '#d9c496',
    'paper-line': '#a98d5b',
    veil: 'rgba(255, 252, 240, 0.6)',
    slot: 'rgba(120, 88, 40, 0.08)',
    'card-rim': 'rgba(255, 240, 205, 0.7)',
    step: '#efe0bb',
    knob: '#cdb684',
    /** Floating sheets let a little sea through; a sheet that lies on the map is solid. */
    float: 'rgba(247, 237, 212, 0.93)',
    'float-full': css(DISC),
    'float-edge': 'rgba(74, 48, 22, 0.55)',
    // timber: things to press
    timber: '#7d5232',
    'timber-edge': '#c08a58',
    'timber-d': '#3a210f',
    'timber-lit': 'rgba(255, 224, 170, 0.38)',
    'timber-low': 'rgba(40, 18, 6, 0.42)',
    'timber-text': 'rgba(30, 12, 2, 0.8)',
    // brass: the next step, or what is selected
    'brass-hi': css(BRASS_HI),
    brass: css(BRASS),
    'brass-lo': '#c98c24',
    'brass-d': '#8a5a14',
    'brass-ink': '#2b1703',
    'brass-lit': '#fff3c4',
    // meanings
    good: '#28703d',
    bad: css(BAD),
    'bad-soft': 'rgba(179, 38, 30, 0.14)',
    focus: '#0b57d0',
    // sea and shadow
    sea: css(SEA),
    'sea-d': '#143a50',
    'sea-lit': 'rgba(255, 246, 214, 0.2)',
    'sea-low': 'rgba(7, 30, 46, 0.42)',
    'sea-text': 'rgba(6, 26, 38, 0.9)',
    cast: 'rgba(12, 28, 38, 0.38)',
    'cast-soft': 'rgba(6, 24, 36, 0.42)',
    'cast-piece': 'rgba(25, 14, 6, 0.42)',
    /** Behind a dialog. */
    dusk: 'rgba(8, 24, 34, 0.45)',
    stone: '#cdbb98',
    // dice
    'die-face': css(DIE_FACE),
    'die-edge': css(DIE_EDGE),
    'die-red': css(DIE_RED),
    'die-red-edge': css(DIE_RED_EDGE),
    // the board of table mode
    shelf: 'rgba(118, 205, 205, 0.55)',
    foam: 'rgba(240, 252, 247, 0.9)',
    shore: '#74532f',
    beach: css(BEACH),
    'hex-edge': '#6e5230',
    dim: DIM,
    lit: css(LIT),
    'lit-fill': LIT_FILL,
    'lit-glow': LIT_GLOW,
    disc: css(DISC),
    'disc-hi': css(DISC_HI),
    'disc-lo': css(DISC_LO),
    'disc-ring': css(DISC_RING),
    pier: css(PIER),
    sign: css(DISC),
    'sign-rim': css(SIGN_RIM),
  },
  type: {
    display: "Rakkas, Tajawal, 'Segoe UI', serif",
    reading: "Tajawal, system-ui, 'Segoe UI', Roboto, sans-serif",
    size: {
      title: 60,
      total: 58,
      score: 40,
      primary: 31,
      name: 24,
      heading: 18,
      strong: 16,
      body: 15,
      small: 13.5,
      tiny: 12,
    },
  },
  space: [4, 8, 12, 16, 24, 32],
  corner: [4, 8, 12],
  depth: [
    '0 4px 14px var(--cast-soft)',
    '2px 4px 0 var(--cast)',
    '6px 8px 0 var(--cast)',
    '4px 6px 14px var(--cast-soft)',
  ],
  hexRadius: 100,
  light: { x: -1, y: -1 },
  shadow: { color: 0x1a0f08, alpha: 0.32, offset: 5 },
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
    lane: 0x1a2c38,
    vignette: ['rgba(5, 20, 35, 0)', 'rgba(5, 20, 35, 0.4)'],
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
  token: { face: DISC, rim: DISC_RING, ink: INK, hot: BAD, radius: 0.3 },
  resource: {
    wood: { color: 0x3f7a3a },
    brick: { color: 0xc0643a },
    wool: { color: 0x8fc75a },
    grain: { color: 0xe3b745 },
    ore: { color: 0x8a8f99 },
  },
  harbor: {
    badge: DISC,
    rim: SIGN_RIM,
    ink: INK,
    pier: PIER,
    colors: {
      generic: DISC,
      wood: 0x3f7a3a,
      brick: 0xc0643a,
      wool: 0x8fc75a,
      grain: 0xe3b745,
      ore: 0x8a8f99,
    },
  },
  players: [
    // matched to the painted pieces
    {
      color: 0x3b6ea5,
      dark: 0x274b73,
      light: 0x7fa9d6,
      cloth: 0x2f5d8e,
      on: CREAM,
      pattern: 'plain',
      emblem: 'circle',
      name: 'Blue',
    },
    {
      color: 0xe0a82e,
      dark: 0x8a6110,
      light: 0xffe08d,
      cloth: 0xe0a82e,
      on: INK,
      pattern: 'stripes',
      emblem: 'triangle',
      name: 'Yellow',
    },
    {
      color: 0x4c8c3b,
      dark: 0x2d5a22,
      light: 0x8fc67b,
      cloth: 0x3d7430,
      on: CREAM,
      pattern: 'dots',
      emblem: 'square',
      name: 'Green',
    },
    {
      color: 0xc4453b,
      dark: 0x7d2720,
      light: 0xec8d80,
      cloth: 0xa5382f,
      on: CREAM,
      pattern: 'hatch',
      emblem: 'diamond',
      name: 'Red',
    },
    // table mode only
    {
      color: 0x7a4fa3,
      dark: 0x4c2d6b,
      light: 0xb592d6,
      cloth: 0x65408a,
      on: CREAM,
      pattern: 'waves',
      emblem: 'star',
      name: 'Violet',
    },
    {
      color: 0xe9dfc8,
      dark: 0x6d5c39,
      light: 0xb9a57c,
      cloth: 0xe9dfc8,
      on: INK,
      pattern: 'bands',
      emblem: 'chevrons',
      name: 'Ivory',
    },
  ],
  robber: { body: 0x2e2a2a, light: 0x6a6262 },
  tracks: TRACKS,
  commodity: { fabric: 0xb98fd0, ingot: 0x9aa3ad, scroll: 0xe9dcb4 },
  highlight: { color: 0xffd34d, hover: 0xfff3b0 },
  dice: {
    face: DIE_FACE,
    pip: INK,
    edge: DIE_EDGE,
    red: { face: DIE_RED, pip: MARK, edge: DIE_RED_EDGE },
  },
  rolled: { rim: LIT, halo: LIT_GLOW, fill: LIT_FILL, dim: DIM },
  fx: { white: 0xffffff, glint: 0xfff6dd, asleep: 0xc4c4c4, paper: [LIT, CREAM, 0x2f7a8a] },
  motion: MOTION,
};

const goods = (t: Theme): [string, string][] => [
  ...Object.entries(t.resource).map(([k, v]): [string, string] => [k, css(v.color)]),
  ...Object.entries(t.commodity).map(([k, v]): [string, string] => [k, css(v)]),
];

/** Every CSS variable the page uses, by name. */
export function themeVars(t: Theme): Record<string, string> {
  const px = (n: number) => `${n}px`;
  return Object.fromEntries([
    ...Object.entries(t.ui).map(([k, v]) => [`--${k}`, v]),
    ...Object.entries(t.tracks).flatMap(([k, c]) => [
      [`--${k}`, css(c.color)],
      [`--${k}-d`, css(c.dark)],
      [`--${k}-l`, css(c.light)],
    ]),
    ...t.players.flatMap((p, i) => [
      [`--seat-${i}`, css(p.color)],
      [`--seat-${i}-l`, css(p.light)],
      [`--seat-${i}-d`, css(p.dark)],
      [`--seat-${i}-f`, css(p.cloth)],
      [`--seat-${i}-on`, css(p.on)],
    ]),
    ...goods(t).map(([k, c]) => [`--res-${k}`, c]),
    ...Object.entries(t.type.size).map(([k, n]) => [`--fs-${k}`, px(n)]),
    ['--display', t.type.display],
    ['--text', t.type.reading],
    ...t.space.map((n) => [`--s${n}`, px(n)]),
    ...t.corner.map((n) => [`--r${n}`, px(n)]),
    ...t.depth.map((v, i) => [`--depth-${i + 1}`, v]),
    ...motionVars(t.motion),
  ]) as Record<string, string>;
}

/** The rule that `vite.config.ts` writes into the page, so the first paint already has it. */
export const themeCss = (t: Theme): string =>
  `:root{${Object.entries(themeVars(t))
    .map(([k, v]) => `${k}:${v}`)
    .join(';')}}`;
