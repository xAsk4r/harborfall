/**
 * How every sound of the game is cut from its recordings. `build.ts` turns this into the files in
 * `src/assets/audio`; which moment plays which file is in `src/render/sounds.ts`.
 */

/** A piece of one recording. Times in seconds, `gain` in dB, `rate` changes pitch and speed. */
export interface Layer {
  readonly src: string;
  readonly from: number;
  readonly len: number;
  readonly at?: number;
  readonly gain?: number;
  readonly rate?: number;
  readonly hp?: number;
  readonly lp?: number;
  readonly fadeIn?: number;
  readonly fadeOut?: number;
  readonly reverse?: boolean;
  /** A little room around it. */
  readonly room?: boolean;
}

export interface Recipe {
  /** Sounds of one group are levelled alike: at most 3 dB between any two. */
  readonly group: Group;
  readonly len: number;
  readonly layers: readonly Layer[];
  /** Seconds at the end that run into the beginning, for a sound without an end. */
  readonly loop?: number;
  /** Seconds of the beginning repeated after the end: encoders spoil the first and last moment. */
  readonly over?: number;
}

/** Highest momentary loudness (LUFS, a window of 400 ms) that the sounds of a group are brought to. */
export const GROUPS = {
  dice: -24,
  build: -20,
  grow: -18,
  cards: -25,
  foes: -20,
  raid: -17,
  turn: -22,
  awards: -18,
  paper: -25,
  press: -32,
  sea: -23,
} as const;
export type Group = keyof typeof GROUPS;

type More = Omit<Layer, 'src' | 'from' | 'len'>;
const cut =
  (src: string) =>
  (from: number, len: number, more: More = {}): Layer => ({ src, from, len, ...more });

const nail = cut('0005.wav');
const sword = cut('0129.wav');
const beach = cut('0265.wav');
const gavel = cut('1588.flac');
const rubble = cut('1634.flac');
const bell = cut('2703.flac');
const rope = cut('3420.flac');
const ropes = cut('3421.flac');
const anvil = cut('3589.flac');
const horn = cut('704440.mp3');
const callHorn = cut('392180.mp3');
const drumDeep = cut('345620.mp3');
const drumLow = cut('345636.mp3');
const drumDry = cut('345629.mp3');
const drumTap = cut('345635.mp3');
const dieOnWood = cut('558204.mp3');
const sail = cut('448975.mp3');
const creak = cut('456814.mp3');
const planks = cut('577452.mp3');
const stone = (n: 1 | 2 | 3) => cut(['569498.mp3', '569501.mp3', '569502.mp3'][n - 1] as string);
const casino = (name: string) => cut(`casino/${name}.ogg`);
const rpg = (name: string) => cut(`rpg/${name}.ogg`);

const dice = (n: number, from: number): Recipe => ({
  group: 'dice',
  len: 0.44,
  layers: [casino(`dice-shake-${n}`)(from, 0.44, { fadeOut: 0.12 })],
});

/** One die touches the table: the die itself, and the wood under it. */
const knock = (die: Layer, rate: number): Recipe => ({
  group: 'dice',
  len: 0.24,
  layers: [die, gavel(0.025, 0.14, { rate, gain: -7, lp: 2600, fadeOut: 0.08 })],
});

const road = (plank: number, stroke: number, rate: number): Recipe => ({
  group: 'build',
  len: 0.5,
  layers: [
    planks(plank, 0.3, { rate, gain: -8, lp: 3200, fadeOut: 0.15 }),
    nail(stroke, 0.26, { at: 0.13, rate: rate * 0.96, fadeOut: 0.12 }),
  ],
});

const settlement = (plank: number, stroke: number, rate: number): Recipe => ({
  group: 'build',
  len: 0.85,
  layers: [
    planks(plank, 0.42, { rate, gain: -4, lp: 4500, fadeOut: 0.2 }),
    drumTap(0, 0.4, { rate: 0.9, gain: -12, fadeOut: 0.2 }),
    nail(stroke, 0.24, { at: 0.24, rate, gain: -2, fadeOut: 0.1 }),
    nail(stroke + 0.63, 0.3, { at: 0.44, rate: rate * 1.06, gain: -1, fadeOut: 0.15 }),
  ],
});

const launch = (rate: number, flap: number): Recipe => ({
  group: 'build',
  len: 0.95,
  layers: [
    ropes(0.16, 0.8, { rate, gain: -4, fadeOut: 0.3 }),
    creak(0.25, 0.9, { rate: rate * 0.8, gain: -17, lp: 2600, fadeIn: 0.05, fadeOut: 0.4 }),
    sail(flap, 0.45, { at: 0.12, gain: -9, lp: 4000, fadeIn: 0.02, fadeOut: 0.25 }),
  ],
});

const splash = (src: string, from: number, rate: number): Recipe => ({
  group: 'build',
  len: 1,
  layers: [cut(src)(from, 0.95, { rate, lp: 6500, fadeOut: 0.5 })],
});

const knight = (rate: number, latch: number): Recipe => ({
  group: 'build',
  len: 0.8,
  layers: [
    rpg('dropLeather')(0.01, 0.35, { rate: rate * 0.8, gain: -4, fadeOut: 0.15 }),
    rpg('metalLatch')(0.01, 0.24, { at: latch, rate: rate * 0.9, gain: -12 }),
    sword(0.06, 0.7, { at: 0.16, rate, gain: -6, fadeOut: 0.4 }),
  ],
});

/** A stroke on the anvil that rings out before the next one of the recording. */
const STROKES = [7.065, 9.185, 10.505, 11.635, 22.405] as const;
const stroke = (n: number, more: More): Layer =>
  anvil(STROKES[n] as number, 0.8, { hp: 160, fadeOut: 0.55, room: true, ...more });

/** The city grows: a stroke more and a tone higher with each level, brass and a drum at the top. */
const grow = (level: 1 | 2 | 3 | 4 | 5): Recipe => {
  const rate = 0.84 * 1.09 ** (level - 1);
  const strokes = [1, 2, 2, 3, 4][level - 1] as number;
  const last = (strokes - 1) * 0.17;
  return {
    group: 'grow',
    len: 0.9 + last,
    layers: [
      ...Array.from({ length: strokes }, (_, i) =>
        stroke(i, { at: i * 0.17, rate, gain: i === strokes - 1 ? 0 : -5 }),
      ),
      ...(level >= 3
        ? [bell(0.035, 1, { at: last, rate: 0.42 * 1.09 ** level, gain: -17, fadeOut: 0.6 })]
        : []),
      ...(level >= 4 ? [drumLow(0, 0.9, { at: last, gain: -7, fadeOut: 0.5 })] : []),
    ],
  };
};

const deal = (slide: number, place: number, from: number): Recipe => ({
  group: 'cards',
  len: 0.46,
  layers: [
    casino(`card-slide-${slide}`)(0, 0.4, { fadeOut: 0.15 }),
    casino(`card-place-${place}`)(from, 0.24, { at: 0.2, gain: -2, fadeOut: 0.08 }),
  ],
});
const card = (slide: number): Recipe => ({
  group: 'cards',
  len: 0.45,
  layers: [casino(`card-slide-${slide}`)(0, 0.45, { fadeOut: 0.15 })],
});

const robber = (steps: readonly [number, number, number], cloth: string): Recipe => ({
  group: 'foes',
  len: 0.66,
  layers: [
    ...steps.map((n, i) =>
      rpg(`footstep0${n}`)(0, 0.24, { at: i * 0.18, rate: 0.72, gain: -2, lp: 3000 }),
    ),
    rpg(cloth)(0, 0.6, { rate: 0.85, gain: -5, fadeOut: 0.25 }),
  ],
});

/** Drums of the raiders: closer together, higher and joined by a horn as they come near. */
const march = (hits: readonly number[], rate: number, call: number | null): Recipe => ({
  group: 'foes',
  len: 1.45,
  layers: [
    ...hits.map((at, i) =>
      (i % 2 === 0 ? drumLow : drumDry)(0, 0.8, { at, rate, gain: i % 2 ? -3 : 0, fadeOut: 0.45 }),
    ),
    creak(0.3, 1.4, { rate: 0.62, gain: -21, lp: 1500, fadeIn: 0.2, fadeOut: 0.7 }),
    ...(call === null
      ? []
      : [horn(1.4, 1.2, { rate: 0.5, gain: call, lp: 900, fadeIn: 0.3, fadeOut: 0.8 })]),
  ],
});

const turn = (rate: number): Recipe => ({
  group: 'turn',
  len: 1,
  layers: [bell(0.035, 1, { rate: 0.55 * rate, lp: 5200, fadeOut: 0.7 })],
});

const press = (n: number): Recipe => ({
  group: 'press',
  len: 0.11,
  layers: [
    casino(`chip-lay-${n}`)(0.01, 0.1, { rate: 0.8, gain: -8, lp: 2600, fadeOut: 0.06 }),
    gavel(0.025, 0.08, { rate: 1.25, lp: 2400, fadeOut: 0.06 }),
  ],
});

export const RECIPES: Readonly<Record<string, Recipe>> = {
  'dice-1': dice(1, 0.3),
  'dice-2': dice(2, 0.5),
  'dice-3': dice(3, 0.38),
  'knock-1': knock(casino('die-throw-1')(0.145, 0.15, { fadeOut: 0.08 }), 0.8),
  'knock-2': knock(casino('die-throw-4')(0.112, 0.15, { fadeOut: 0.08 }), 0.72),
  'knock-3': knock(dieOnWood(0.285, 0.13, { gain: 1, fadeOut: 0.07 }), 0.88),
  total: {
    group: 'dice',
    len: 0.65,
    layers: [
      gavel(0.025, 0.3, { rate: 0.82 }),
      drumTap(0, 0.6, { gain: -10, fadeOut: 0.35 }),
      casino('die-throw-4')(0.112, 0.15, { at: 0.035, gain: -9, fadeOut: 0.08 }),
    ],
  },
  seven: {
    group: 'dice',
    len: 2,
    layers: [
      drumDeep(0, 1.6, { rate: 0.72, fadeOut: 0.9 }),
      gavel(0.025, 0.3, { rate: 0.6, gain: -8 }),
      horn(2, 1.05, { at: 0.05, rate: 0.5, gain: -10, lp: 650, fadeIn: 0.12, fadeOut: 0.65 }),
      horn(3, 1.0, { at: 0.05, rate: 0.53, gain: -14, lp: 650, fadeIn: 0.2, fadeOut: 0.65 }),
    ],
  },

  'road-1': road(2.43, 5.215, 0.95),
  'road-2': road(4.72, 5.855, 1.02),
  'road-3': road(7.19, 6.475, 1.09),
  'settlement-1': settlement(0.23, 7.135, 0.9),
  'settlement-2': settlement(2.43, 8.42, 0.97),
  'settlement-3': settlement(4.72, 9.055, 1.03),
  city: {
    group: 'build',
    len: 1.2,
    layers: [
      stone(1)(0, 0.9, { rate: 0.72, fadeOut: 0.4 }),
      stone(3)(0, 0.8, { at: 0.17, rate: 0.8, gain: -3, fadeOut: 0.4 }),
      drumLow(0, 0.7, { gain: -9, fadeOut: 0.4 }),
      stroke(1, { at: 0.36, rate: 0.95, gain: -13 }),
    ],
  },
  wall: {
    group: 'build',
    len: 1.35,
    layers: [
      stone(1)(0, 0.9, { rate: 0.55, fadeOut: 0.4 }),
      stone(2)(0, 0.7, { at: 0.2, rate: 0.6, gain: -1, fadeOut: 0.3 }),
      stone(3)(0, 0.8, { at: 0.42, rate: 0.52, gain: 1, fadeOut: 0.4 }),
      rubble(5.75, 0.8, { at: 0.05, rate: 0.8, gain: -16, lp: 2200, fadeIn: 0.05, fadeOut: 0.5 }),
    ],
  },
  'sail-1': launch(0.92, 2.17),
  'sail-2': launch(1, 10.83),
  'sail-3': launch(1.08, 14.62),
  'splash-1': splash('1529.flac', 0.07, 0.86),
  'splash-2': splash('1530.flac', 0.115, 0.9),
  'splash-3': splash('1519.flac', 0.15, 1),
  'knight-1': knight(0.94, 0.09),
  'knight-2': knight(1, 0.07),
  'knight-3': knight(1.07, 0.11),
  'grow-1': grow(1),
  'grow-2': grow(2),
  'grow-3': grow(3),
  'grow-4': grow(4),
  'grow-5': grow(5),
  capital: {
    group: 'grow',
    len: 2.6,
    layers: [
      stroke(0, { rate: 1 }),
      stroke(1, { at: 0.2, rate: 1.12, gain: -2 }),
      drumDeep(0, 1.6, { gain: -5, fadeOut: 0.8 }),
      drumLow(0, 1, { at: 0.4, gain: -5, fadeOut: 0.6 }),
      bell(0.035, 2, { at: 0.4, rate: 0.55, gain: -9, fadeOut: 1.4 }),
      bell(0.035, 1.6, { at: 0.58, rate: 0.825, gain: -14, fadeOut: 1.2 }),
      horn(1.2, 1.7, { at: 0.4, rate: 1, gain: -17, lp: 2200, fadeIn: 0.2, fadeOut: 1.1 }),
    ],
  },

  'deal-1': deal(1, 1, 0),
  'deal-2': deal(2, 2, 0),
  'deal-3': deal(3, 4, 0.13),
  'card-1': card(4),
  'card-2': card(6),
  'card-3': card(8),

  'robber-1': robber([0, 2, 3], 'cloth1'),
  'robber-2': robber([1, 7, 8], 'clothBelt'),
  'robber-3': robber([6, 3, 0], 'clothBelt2'),
  thump: {
    group: 'foes',
    len: 0.8,
    layers: [
      rpg('dropLeather')(0.01, 0.4, { rate: 0.6, gain: -2, lp: 2500, fadeOut: 0.2 }),
      drumLow(0, 0.75, { rate: 0.85, gain: -1, fadeOut: 0.5 }),
    ],
  },
  pirate: {
    group: 'foes',
    len: 1.35,
    layers: [
      drumDeep(0, 1, { rate: 0.8, gain: -2, fadeOut: 0.7 }),
      creak(0.2, 1.6, { rate: 0.6, gain: -15, lp: 2200, fadeIn: 0.04, fadeOut: 0.6 }),
      sail(14.8, 0.6, { at: 0.2, rate: 0.8, gain: -10, lp: 3000, fadeIn: 0.03, fadeOut: 0.35 }),
      rope(0.28, 0.6, { at: 0.35, rate: 0.75, gain: -9, fadeOut: 0.3 }),
    ],
  },
  'march-1': march([0, 0.62], 0.82, null),
  'march-2': march([0, 0.42, 0.84], 0.9, -20),
  'march-3': march([0, 0.24, 0.48, 0.66, 0.84], 0.98, -13),

  raid: {
    group: 'raid',
    len: 2.9,
    layers: [
      horn(0.7, 1.45, { rate: 0.5, gain: -2, fadeIn: 0.03, fadeOut: 0.9 }),
      horn(3, 1.2, { at: 0.12, rate: 0.75, gain: -9, fadeIn: 0.06, fadeOut: 0.8 }),
      callHorn(0.05, 1.6, { at: 0.02, rate: 0.5, gain: -4, fadeOut: 0.8 }),
      ...[0, 0.55, 1.1, 1.38, 1.65].map((at) => drumDeep(0, 0.9, { at, gain: -3, fadeOut: 0.5 })),
    ],
  },
  clash: {
    group: 'raid',
    len: 1.1,
    layers: [
      sword(0.1, 0.6, { gain: -2, fadeOut: 0.3 }),
      sword(0.06, 0.6, { at: 0.2, rate: 1.14, gain: -4, fadeOut: 0.3 }),
      sword(0.12, 0.6, { at: 0.37, rate: 0.88, gain: -2, fadeOut: 0.3 }),
      rpg('metalPot2')(0, 0.5, { at: 0.2, rate: 0.7, gain: -17, fadeOut: 0.3 }),
      rpg('chop')(0, 0.24, { at: 0.36, rate: 0.7, gain: -6 }),
      drumDry(0, 0.7, { gain: -5, fadeOut: 0.4 }),
      drumLow(0, 0.7, { at: 0.36, gain: -4, fadeOut: 0.4 }),
    ],
  },
  'raid-won': {
    group: 'raid',
    len: 2.7,
    layers: [
      horn(0.7, 1.4, { rate: 1, gain: -4, fadeIn: 0.02, fadeOut: 0.5 }),
      horn(0.7, 2.7, { at: 0.42, rate: 1.5, gain: -6, fadeIn: 0.03, fadeOut: 1.2 }),
      horn(1.2, 1.9, { at: 0.42, rate: 0.75, gain: -8, fadeIn: 0.03, fadeOut: 1.2 }),
      drumDeep(0, 1.2, { gain: -3, fadeOut: 0.6 }),
      drumLow(0, 1.2, { at: 0.42, gain: -1, fadeOut: 0.6 }),
      bell(0.035, 1.8, { at: 0.42, rate: 0.55, gain: -13, fadeOut: 1.2 }),
    ],
  },
  'raid-lost': {
    group: 'raid',
    len: 2.9,
    layers: [
      rubble(5.74, 2.2, { rate: 0.82, gain: -5, lp: 4500, fadeIn: 0.01, fadeOut: 1.1 }),
      stone(1)(0, 0.9, { rate: 0.5, fadeOut: 0.4 }),
      drumDeep(0, 1.6, { rate: 0.7, gain: 1, fadeOut: 0.8 }),
      drumDeep(0, 1.6, { at: 0.75, rate: 0.62, gain: 0, fadeOut: 0.9 }),
      horn(2, 1.35, { at: 0.1, rate: 0.5, gain: -8, lp: 800, fadeIn: 0.15, fadeOut: 0.95 }),
      horn(3, 1.3, { at: 0.1, rate: 0.472, gain: -12, lp: 800, fadeIn: 0.2, fadeOut: 0.95 }),
    ],
  },

  'turn-1': turn(1),
  'turn-2': turn(1.03),
  'turn-3': turn(0.97),
  route: {
    group: 'awards',
    len: 2.1,
    layers: [
      ropes(0.16, 0.9, { gain: -3, fadeOut: 0.3 }),
      nail(6.475, 0.24, { at: 0.3, gain: -4 }),
      nail(7.135, 0.24, { at: 0.5, rate: 1.06, gain: -3 }),
      drumLow(0, 1, { at: 0.7, gain: -4, fadeOut: 0.6 }),
      bell(0.035, 1.4, { at: 0.7, rate: 0.55, gain: -5, fadeOut: 1 }),
      bell(0.035, 1.2, { at: 0.88, rate: 0.825, gain: -9, fadeOut: 0.9 }),
    ],
  },
  army: {
    group: 'awards',
    len: 2.1,
    layers: [
      sword(0.06, 0.7, { gain: -6, fadeOut: 0.4 }),
      sword(0.06, 0.7, { at: 0.24, rate: 0.88, gain: -7, fadeOut: 0.4 }),
      drumLow(0, 0.7, { gain: -3, fadeOut: 0.4 }),
      drumLow(0, 0.7, { at: 0.3, gain: -3, fadeOut: 0.4 }),
      drumDeep(0, 1.3, { at: 0.6, gain: -1, fadeOut: 0.8 }),
      horn(0.7, 1.4, { at: 0.6, rate: 1, gain: -13, lp: 2600, fadeIn: 0.05, fadeOut: 1 }),
    ],
  },
  undo: {
    group: 'paper',
    len: 0.5,
    layers: [
      rpg('bookFlip1')(0.05, 0.45, { reverse: true, rate: 1.05, fadeIn: 0.12, fadeOut: 0.05 }),
    ],
  },
  win: {
    group: 'awards',
    len: 5,
    layers: [
      horn(0.7, 2, { rate: 0.75, gain: -5, fadeIn: 0.02, fadeOut: 0.9 }),
      horn(0.7, 3.4, { at: 0.7, rate: 1, gain: -4, fadeIn: 0.03, fadeOut: 1.4 }),
      horn(0.7, 4.6, { at: 1.4, rate: 1.5, gain: -7, fadeIn: 0.04, fadeOut: 2 }),
      horn(0.7, 2.3, { at: 1.4, rate: 0.75, gain: -8, fadeIn: 0.04, fadeOut: 1.4 }),
      ...[0, 0.35, 0.7, 1.05, 1.225].map((at) => drumLow(0, 1, { at, gain: -4, fadeOut: 0.5 })),
      drumDeep(0, 2, { at: 1.4, gain: 0, fadeOut: 1.2 }),
      drumDeep(0, 2, { at: 2.4, gain: -3, fadeOut: 1.2 }),
      bell(0.035, 2.5, { at: 1.4, rate: 0.55, gain: -11, fadeOut: 1.8 }),
      bell(0.035, 2.2, { at: 1.75, rate: 0.825, gain: -15, fadeOut: 1.8 }),
      bell(0.035, 2, { at: 2.4, rate: 0.55, gain: -13, fadeOut: 1.8 }),
    ],
  },

  'page-1': {
    group: 'paper',
    len: 0.65,
    layers: [rpg('bookFlip1')(0, 0.65, { fadeOut: 0.2 })],
  },
  'page-2': {
    group: 'paper',
    len: 0.45,
    layers: [rpg('bookFlip2')(0, 0.43, { fadeOut: 0.12 })],
  },
  'page-3': {
    group: 'paper',
    len: 0.5,
    layers: [
      rpg('bookFlip3')(0, 0.23, {}),
      rpg('bookFlip2')(0.08, 0.34, { at: 0.12, rate: 1.1, gain: 4, fadeOut: 0.12 }),
    ],
  },
  'press-1': press(1),
  'press-2': press(2),
  'press-3': press(3),

  // 26 seconds that come round again, and a little of the beginning after them (see MIX.seaFrom)
  sea: { group: 'sea', len: 26, loop: 3, over: 0.4, layers: [beach(12, 29, { hp: 60, lp: 6000 })] },
};
