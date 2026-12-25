/**
 * Every sound of the game: which files an id may play, how loud, and how it behaves. The files are
 * cut by `scripts/sound/build.ts`; where they come from is in docs/design/SOUNDS.md.
 */
export interface SoundSpec {
  /** Names in `src/assets/audio`. With several, never the same one twice in a row. */
  readonly files: readonly string[];
  /** 1 is the level of the file; the files of a group are equally loud. */
  readonly volume: number;
  /** Seconds between two of the same kind: closer ones wait their turn, `row` of them at most. */
  readonly gap?: number;
  readonly row?: number;
  /** Done by the person at the screen: as loud and as long as ever, whoever is on turn. */
  readonly own?: boolean;
  /** Concerns everybody, so an opponent's is not softer. */
  readonly shared?: boolean;
  /** The sea steps back for it. */
  readonly dip?: boolean;
  /** What still rings of these ends when it starts. */
  readonly ends?: readonly SoundId[];
}

const three = (name: string): readonly string[] => [1, 2, 3].map((n) => `${name}-${n}`);
const KNOCKS = three('knock');

const SPECS = {
  // ---- dice: the rattle in the hand, each touch of the table, and what they show ----
  dice: { files: three('dice'), volume: 1 },
  knock1: { files: KNOCKS, volume: 1 },
  knock2: { files: KNOCKS, volume: 0.6 },
  knock3: { files: KNOCKS, volume: 0.36 },
  knock4: { files: KNOCKS, volume: 0.22 },
  total: { files: ['total'], volume: 0.9 },
  seven: { files: ['seven'], volume: 1, shared: true },

  // ---- building ----
  road: { files: three('road'), volume: 1 },
  settlement: { files: three('settlement'), volume: 1 },
  city: { files: ['city'], volume: 1 },
  wall: { files: ['wall'], volume: 1 },
  ship: { files: three('sail'), volume: 0.8 },
  splash: { files: three('splash'), volume: 0.5 },
  knight: { files: three('knight'), volume: 0.9 },
  grow1: { files: ['grow-1'], volume: 0.7 },
  grow2: { files: ['grow-2'], volume: 0.77 },
  grow3: { files: ['grow-3'], volume: 0.84 },
  grow4: { files: ['grow-4'], volume: 0.92 },
  grow5: { files: ['grow-5'], volume: 1 },
  capital: { files: ['capital'], volume: 1, shared: true },

  // ---- cards ----
  deal: { files: three('deal'), volume: 1, gap: 0.13, row: 4 },
  card: { files: three('card'), volume: 1, gap: 0.13, row: 2 },
  trade: { files: three('deal'), volume: 1, gap: 0.13, row: 2 },

  // ---- foes ----
  robber: { files: three('robber'), volume: 0.8 },
  thump: { files: ['thump'], volume: 0.9 },
  pirate: { files: ['pirate'], volume: 0.9 },
  march1: { files: ['march-1'], volume: 0.6, shared: true },
  march2: { files: ['march-2'], volume: 0.78, shared: true },
  march3: { files: ['march-3'], volume: 1, shared: true },
  raid: { files: ['raid'], volume: 1, shared: true, dip: true, ends: ['march3', 'seven'] },
  clash: { files: ['clash'], volume: 0.9, shared: true, dip: true },
  raidWon: { files: ['raid-won'], volume: 1, shared: true, dip: true, ends: ['raid', 'clash'] },
  raidLost: { files: ['raid-lost'], volume: 1, shared: true, dip: true, ends: ['raid', 'clash'] },

  // ---- the game goes on ----
  turn: { files: three('turn'), volume: 0.55 },
  route: { files: ['route'], volume: 0.9 },
  army: { files: ['army'], volume: 0.9 },
  reveal: { files: three('splash'), volume: 0.35 },
  bonus: { files: ['route'], volume: 0.7 },
  undo: { files: ['undo'], volume: 1, own: true },
  win: { files: ['win'], volume: 1, shared: true, dip: true, ends: ['route', 'army'] },

  // ---- hands on the screen ----
  page: { files: three('page'), volume: 1, own: true },
  press: { files: three('press'), volume: 1, own: true },
} as const satisfies Readonly<
  Record<string, Omit<SoundSpec, 'ends'> & { ends?: readonly string[] }>
>;

export type SoundId = keyof typeof SPECS;
export const SOUNDS: Readonly<Record<SoundId, SoundSpec>> = SPECS;
export const isSound = (id: string): id is SoundId => Object.hasOwn(SOUNDS, id);

/** The loop under everything, quiet enough to be forgotten. */
export const SEA = { file: 'sea', volume: 0.2, dipped: 0.2 } as const;

/** Levels and seconds of the mix. */
export const MIX = {
  /** An opponent beside a person. */
  quiet: 0.5,
  /** The loudest the game ever gets (-1 dBFS), and where the bend towards it begins. */
  ceiling: 0.89,
  knee: 0.7,
  /** Two takes of one sound differ a little in pitch. */
  detune: 0.025,
  /** A sound that is cut off, the sea stepping back, coming back, and coming in at first. */
  cut: 0.12,
  dip: 0.25,
  back: 1.8,
  tide: 2.5,
  /** Hurried sounds are also higher, but never more than this. */
  hurried: 1.4,
  /** And never shorter. */
  shortest: 0.22,
  /** More at once would only be noise. */
  voices: 14,
  /** Part of the sea that is the same as its beginning, so that a loop is heard nowhere. */
  seaFrom: 0.15,
  seaLoop: 26,
  /** Encoders put a breath of silence before a sound; louder than this it has begun. */
  silence: 0.004,
  lead: 0.08,
} as const;

/** Drums of the raiders for a step on their track: tension grows as they come near. */
export const marchOf = (step: number): SoundId =>
  step <= 2 ? 'march1' : step <= 4 ? 'march2' : 'march3';
/** A city that develops: a tone higher and fuller with every level. */
export const growOf = (level: number): SoundId =>
  (['grow1', 'grow2', 'grow3', 'grow4', 'grow5'] as const)[Math.min(5, Math.max(1, level)) - 1] ??
  'grow1';
/** Each touch of the dice is lighter than the one before. */
export const knockOf = (hit: number): SoundId =>
  (['knock1', 'knock2', 'knock3', 'knock4'] as const)[Math.min(4, Math.max(1, hit)) - 1] ??
  'knock4';
