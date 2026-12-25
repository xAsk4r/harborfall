/**
 * The one set of times, curves and distances that everything moves by, in both modes. The theme
 * carries it, the board renderer reads it here, and the page reads the same names as CSS variables
 * (`--ms-*`, `--ease-*`, `--go-*`). What each is for: docs/ANIMATIONS.md.
 */
export type Ease = (t: number) => number;

/** How far a thing that settles goes past its place before it comes to rest. */
const OVER = 1.2;

export const EASE = {
  /** Arrives fast and slows down: paper, sheets, lights. */
  arrive: (t) => 1 - (1 - t) ** 3,
  /** Starts and stops slowly: ships, the ring between seats, a screen that sails into place. */
  glide: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  /** Gathers speed and is gone: whatever closes. */
  leave: (t) => t * t,
  /** Heavy things: they arrive fast, go a little too far, and settle once. */
  settle: (t) => 1 + (OVER + 1) * (t - 1) ** 3 + OVER * (t - 1) ** 2,
} as const satisfies Readonly<Record<string, Ease>>;

/** Durations in ms, at normal speed. */
const MS = {
  now: 0,
  // ---- answers and interface transitions, 150-400 (a press is felt sooner) ----
  /** A button gives way under the finger. */
  press: 60,
  /** It comes back; a card lifts under the pointer. */
  answer: 150,
  /** Whatever closes. */
  leave: 160,
  /** A bar or a backdrop appears. */
  fade: 240,
  /** A sheet of parchment unrolls. */
  sheet: 260,
  /** A row joins a list. */
  line: 300,
  /** The turn ring goes to the next place, the longship to its next step. */
  slide: 320,
  dialog: 340,
  /** A card or a private screen turns over. */
  flip: 380,
  /** One screen to another. */
  screen: 400,
  /** Between things that arrive one after another. */
  step: 90,

  // ---- the opening of a game ----
  /** All of it: the land is laid, the numbers settle, the interface arrives. The parts overlap. */
  open: 1600,
  /** One piece of land comes down; the last one starts this much after the first. */
  tile: 420,
  tiles: 520,
  /** One number settles; when the first one does, and how long until the last one starts. */
  number: 340,
  numbersAt: 740,
  numbers: 260,
  barsAt: 1330,

  // ---- dice ----
  /** A throw over the board of a computer game, the landing, and the time to read the total. */
  dice: 1000,
  land: 160,
  read: 430,
  /** People around a table read it together: the window with what to take opens after this. */
  readTable: 900,
  /** The dice lie on the map as long as that window is open; then they go to their place. */
  home: 300,

  // ---- the board ----
  card: 650,
  drop: 480,
  /** A ship that joins the board slides in from open water. */
  launch: 580,
  robber: 820,
  sail: 950,
  /** Mist lifts off a hex. */
  mist: 750,
  /** Land that pays lights up. */
  glow: 1100,
  /** The raiders come one step closer; the board waits that long. */
  advance: 650,
  /** Light runs along the longest road; the board's salute to the winner. */
  sweep: 1300,
  win: 1150,
  /** The board dips under something heavy. */
  thud: 260,

  // ---- marks and announcements ----
  pop: 320,
  pulse: 520,
  /** Pulses of one place closer together than this become one. */
  gap: 220,
  gain: 1300,
  /** A ribbon: whose turn it is, or news that needs a second line. */
  ribbon: 1400,
  news: 2200,

  // ---- particles ----
  puff: 620,
  spark: 580,
  firework: 1000,
  confetti: 5200,
  /** The last of the paper fades. */
  settle: 900,

  // ---- the raid scene: the ship comes in, then the forces, the result and the thanks ----
  raidShip: 1100,
  raidForces: 900,
  raidResult: 1500,
  raidThanks: 1900,

  // ---- idle life ----
  /** A halo breathes once; a boat rises on a swell. */
  breathe: 1500,
  swell: 2400,
  /** The sea drifts by `go.drift` across and half of it down. */
  drift: 213_000,
  /** A layer as large as the screen moves this often: every frame of it repaints everything. */
  driftStep: 33,
  /**
   * The board of a table is drawn at most this often: every frame at 60 or 75 Hz, every second one at
   * 144 Hz. A small graphics chip redraws a big screen no faster, and gets hot trying.
   */
  frame: 13,
  glint: 1100,
  /** Between glints: at least, and at most this much more. */
  glintWait: 260,
  glintMore: 420,
  gull: 11_000,
  /** One beat of its wings. */
  wings: 240,
  gullFirst: 7000,
  gullWait: 24_000,
  gullMore: 20_000,

  // ---- pace of the game itself ----
  /** A message stays this long. */
  toast: 3500,
  /** A computer player thinks; hardly at all when the player skips animations. */
  bot: 520,
  botFast: 90,
  botSkip: 15,
  /** The raid scene closes by itself. */
  raid: 5000,
  raidFast: 2500,
  raidSkip: 900,
} as const;

/** Distances in px: of the screen in the page, of the board in the renderer. */
const GO = {
  /** A button goes down; a row, a sheet, a form and a dialog rise into place. */
  press: 1,
  line: 8,
  sheet: 14,
  rise: 16,
  dialog: 30,
  /** What closes sinks. */
  sink: 10,
  /** The place on turn stands higher; a card lifts under the pointer. */
  lift: 6,
  /** A tile comes down from here. */
  tile: 40,
  /** Height of a thrown die, a falling piece and the robber's jump. */
  toss: 190,
  drop: 150,
  jump: 80,
  /** How high a card arcs on its way to a hand. */
  arc: 110,
  /** A new ship comes from here. */
  launch: 46,
  /** Two pictures of water. */
  drift: 1280,
  /** A winner's houses hop, a ribbon leaves upwards. */
  hop: 34,
  ribbon: 26,
  /** Dips of the board: a piece, a rich piece, the dice, the robber. */
  dip: 2.5,
  dipRich: 5,
  dipDice: 6,
  dipRobber: 8,
} as const;

export interface Motion {
  readonly ms: Readonly<Record<keyof typeof MS, number>>;
  readonly ease: Readonly<Record<keyof typeof EASE, Ease>>;
  readonly go: Readonly<Record<keyof typeof GO, number>>;
  /** How much faster everything plays once someone taps. */
  readonly rush: number;
  /** Share of the time that the fast setting takes. */
  readonly fast: number;
}

export const MOTION: Motion = { ms: MS, ease: EASE, go: GO, rush: 4, fast: 0.45 };

/** Samples of a curve, close enough that no corner shows at 60 frames a second. */
const SAMPLES = 24;

/** A curve in the words of CSS and of the Web Animations API. */
export const cssEase = (f: Ease): string =>
  `linear(${Array.from({ length: SAMPLES + 1 }, (_, i) => +f(i / SAMPLES).toFixed(4)).join(', ')})`;

export function motionVars(m: Motion): [string, string][] {
  return [
    ...Object.entries(m.ms).map(([k, n]): [string, string] => [`--ms-${k}`, `${n}ms`]),
    ...Object.entries(m.go).map(([k, n]): [string, string] => [`--go-${k}`, `${n}px`]),
    ...Object.entries(m.ease).map(([k, f]): [string, string] => [`--ease-${k}`, cssEase(f)]),
    ['--ease-drift', `steps(${Math.round(m.ms.drift / m.ms.driftStep)})`],
    ['--mo-fast', String(m.fast)],
  ];
}
