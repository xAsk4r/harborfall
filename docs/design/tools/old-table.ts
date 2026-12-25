// Table mode before the pieces moved to the device (until e54cfea), kept only for the prototypes and
// the tools in this folder. The game does not use it.

/**
 * Tabletop mode: the pieces and resource cards are physical. The device only shows the board,
 * rolls the dice and keeps each player's private cards, so none of the game engine's rules apply.
 */
import { BOONS, type BoonId, type DevCard, type Resource, type Track } from '../../../src/engine';

export type Rng = () => number;
export type TableMode = 'base' | 'expansion';
export type Terrain = Resource | 'desert' | 'sea' | 'gold';
export const TRACKS: readonly Track[] = ['commerce', 'council', 'academy'];
export const MIN_SEATS = 2;
export const MAX_SEATS = 6;
/** The raiders land after this many sail faces. */
export const RAID_AT = 7;

export interface TableHex {
  /** Centre, in hex widths. */
  readonly x: number;
  readonly y: number;
  readonly terrain: Terrain;
  /** 0 on the desert. */
  readonly token: number;
}
export interface Harbor {
  readonly x: number;
  readonly y: number;
  /** Which side of the hex faces the sea, 0 = east, counting clockwise. */
  readonly side: number;
  /** Null is the 3:1 harbor. */
  readonly res: Resource | null;
}
export interface Board {
  readonly hexes: readonly TableHex[];
  readonly harbors: readonly Harbor[];
}
export interface Seat {
  readonly name: string;
  /** The total this player rolled last, kept as a reminder. */
  readonly last?: number;
  readonly vp: number;
  readonly dev: readonly {
    readonly card: DevCard;
    readonly used: boolean;
    /** Turn it was bought on, and turn it was played on. */
    readonly bought?: number;
    readonly played?: number;
  }[];
  readonly levels: Readonly<Record<Track, number>>;
  readonly boons: readonly BoonId[];
}
export interface Dice {
  readonly a: number;
  readonly b: number;
  /** Expansion only: a track colour, or a sail. */
  readonly event: Track | 'sail' | null;
}
export interface Table {
  readonly mode: TableMode;
  readonly board: Board;
  readonly seats: readonly Seat[];
  readonly current: number;
  readonly turn: number;
  readonly dice: Dice | null;
  readonly raiders: number;
  readonly devDeck: readonly DevCard[];
  readonly boonDecks: Readonly<Record<Track, readonly BoonId[]>>;
  /** Seats that received a card from this turn's gate. */
  readonly got?: readonly number[];
  /** The closing screen is open; the winner is whoever declared it, or null when nobody did. */
  readonly closing?: { readonly winner: number | null };
  /** Every second player sits across the table and reads upside down. */
  readonly around?: boolean;
}

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

const many = <T>(pairs: readonly (readonly [T, number])[]): T[] =>
  pairs.flatMap(([v, n]) => Array<T>(n).fill(v));

const SMALL = {
  rows: [3, 4, 5, 4, 3],
  terrain: many<Terrain>([
    ['wood', 4],
    ['wool', 4],
    ['grain', 4],
    ['brick', 3],
    ['ore', 3],
    ['desert', 1],
  ]),
  tokens: [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12],
  harbors: [null, null, null, null, 'wood', 'brick', 'wool', 'grain', 'ore'] as (Resource | null)[],
};
const LARGE: typeof SMALL = {
  rows: [3, 4, 5, 6, 5, 4, 3],
  terrain: many<Terrain>([
    ['wood', 6],
    ['wool', 6],
    ['grain', 6],
    ['brick', 5],
    ['ore', 5],
    ['desert', 2],
  ]),
  tokens: many<number>([
    [2, 2],
    [3, 3],
    [4, 3],
    [5, 3],
    [6, 3],
    [8, 3],
    [9, 3],
    [10, 3],
    [11, 3],
    [12, 2],
  ]),
  harbors: [null, null, null, null, null, 'wood', 'brick', 'wool', 'wool', 'grain', 'ore'],
};

/** Row height in hex widths for pointy-topped hexes. */
export const ROW = Math.sqrt(3) / 2;
const near = (a: { x: number; y: number }, x: number, y: number): boolean =>
  Math.hypot(a.x - x, a.y - y) < 0.2;

export function buildBoard(players: number, rng: Rng, islands = false): Board {
  const set = players > 4 ? LARGE : SMALL;
  const spots = set.rows.flatMap((n, row) =>
    Array.from({ length: n }, (_, col) => ({
      x: col - (n - 1) / 2,
      y: (row - (set.rows.length - 1) / 2) * ROW,
    })),
  );
  const terrain = shuffle(set.terrain, rng);
  let hexes: TableHex[] = [];
  // reshuffle the numbers until no two 6s/8s touch
  for (let tries = 0; tries < 1000; tries++) {
    const tokens = shuffle(set.tokens, rng);
    hexes = spots.map((p, i) => {
      const t = terrain[i] as Terrain;
      return { ...p, terrain: t, token: t === 'desert' ? 0 : (tokens.pop() as number) };
    });
    const red = hexes.filter((h) => h.token === 6 || h.token === 8);
    if (red.every((a) => red.every((b) => a === b || Math.hypot(a.x - b.x, a.y - b.y) > 1.1)))
      break;
  }
  const coast = hexes.flatMap((h) =>
    Array.from({ length: 6 }, (_, side) => {
      const angle = (side * Math.PI) / 3;
      const open = !hexes.some((o) => near(o, h.x + Math.cos(angle), h.y + Math.sin(angle)));
      return open ? [{ x: h.x, y: h.y, side }] : [];
    }).flat(),
  );
  const around = (e: (typeof coast)[number]) => {
    const a = (e.side * Math.PI) / 3;
    return Math.atan2(e.y + Math.sin(a) / 2, e.x + Math.cos(a) / 2);
  };
  coast.sort((a, b) => around(a) - around(b));
  const kinds = shuffle(set.harbors, rng);
  const harbors = kinds.map((res, i) => ({
    ...(coast[Math.floor((i * coast.length) / kinds.length)] as (typeof coast)[number]),
    res,
  }));
  return { hexes: islands ? [...hexes, ...seaAround(hexes, rng)] : hexes, harbors };
}

const ISLES: readonly Terrain[] = ['gold', 'gold', 'wood', 'brick', 'wool', 'grain', 'ore', 'wool'];
const ISLE_TOKENS = [3, 4, 5, 9, 10, 11, 4, 10];

/** Two rings of sea around the main island, with four small islands in the outer ring. */
function seaAround(land: readonly TableHex[], rng: Rng): TableHex[] {
  const cells: { x: number; y: number; ring: number }[] = [];
  const taken = (x: number, y: number) =>
    land.some((h) => near(h, x, y)) || cells.some((c) => near(c, x, y));
  let edge: readonly { x: number; y: number }[] = land;
  for (let ring = 1; ring <= 2; ring++) {
    const next: typeof cells = [];
    for (const h of edge)
      for (let side = 0; side < 6; side++) {
        const a = (side * Math.PI) / 3;
        const x = h.x + Math.cos(a);
        const y = h.y + Math.sin(a);
        if (!taken(x, y)) {
          const cell = { x, y, ring };
          cells.push(cell);
          next.push(cell);
        }
      }
    edge = next;
  }
  const outer = cells
    .filter((c) => c.ring === 2)
    .sort((a, b) => Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x));
  // four pairs of neighbours, a quarter turn apart
  const isles = [0, 1, 2, 3].flatMap((q) => {
    const first = outer[Math.floor((q * outer.length) / 4)] as (typeof outer)[number];
    const second = outer.find(
      (c) => c !== first && Math.abs(Math.hypot(c.x - first.x, c.y - first.y) - 1) < 0.2,
    );
    return second ? [first, second] : [first];
  });
  const terrain = shuffle(ISLES, rng);
  const tokens = shuffle(ISLE_TOKENS, rng);
  return cells.map(({ x, y, ring }) => {
    const i = isles.findIndex((c) => c.ring === ring && c.x === x && c.y === y);
    return i < 0
      ? { x, y, terrain: 'sea', token: 0 }
      : { x, y, terrain: terrain[i] as Terrain, token: tokens[i] as number };
  });
}

function devDeck(players: number, rng: Rng): DevCard[] {
  const big = players > 4;
  return shuffle(
    many<DevCard>([
      ['knight', big ? 20 : 14],
      ['victory_point', 5],
      ['road_building', big ? 3 : 2],
      ['year_of_plenty', big ? 3 : 2],
      ['monopoly', big ? 3 : 2],
    ]),
    rng,
  );
}

const boonDeck = (track: Track, rng: Rng): BoonId[] =>
  shuffle(
    BOONS.filter((b) => b.deck === track).flatMap((b) => Array<BoonId>(b.count).fill(b.id)),
    rng,
  );

export function newTable(
  names: readonly string[],
  mode: TableMode,
  rng: Rng,
  islands = false,
): Table {
  const base = mode === 'base';
  return {
    mode,
    board: buildBoard(names.length, rng, islands),
    seats: names.map((name) => ({
      name,
      vp: 0,
      dev: [],
      levels: { commerce: 0, council: 0, academy: 0 },
      boons: [],
    })),
    current: 0,
    turn: 1,
    dice: null,
    raiders: 0,
    devDeck: base ? devDeck(names.length, rng) : [],
    boonDecks: {
      commerce: base ? [] : boonDeck('commerce', rng),
      council: base ? [] : boonDeck('council', rng),
      academy: base ? [] : boonDeck('academy', rng),
    },
  };
}

export const setSeat = (t: Table, i: number, patch: Partial<Seat>): Table => ({
  ...t,
  seats: t.seats.map((s, k) => (k === i ? { ...s, ...patch } : s)),
});

/** Who draws from `track` when the red die shows `red`, starting with the current player. */
export function eligible(t: Table, track: Track, red: number): number[] {
  return t.seats
    .map((_, k) => (t.current + k) % t.seats.length)
    .filter((i) => {
      const level = t.seats[i]?.levels[track] ?? 0;
      return level > 0 && red <= level + 1;
    });
}

export function drawBoon(t: Table, seat: number, track: Track): Table {
  const [card, ...rest] = t.boonDecks[track];
  const s = t.seats[seat];
  if (card === undefined || s === undefined) return t;
  return {
    ...setSeat(t, seat, { boons: [...s.boons, card] }),
    boonDecks: { ...t.boonDecks, [track]: rest },
  };
}

/** A used or discarded progress card goes to the bottom of its deck. */
export function dropBoon(t: Table, seat: number, index: number): Table {
  const s = t.seats[seat];
  const card = s?.boons[index];
  if (s === undefined || card === undefined) return t;
  const deck = BOONS.find((b) => b.id === card)?.deck as Track;
  return {
    ...setSeat(t, seat, { boons: s.boons.filter((_, k) => k !== index) }),
    boonDecks: { ...t.boonDecks, [deck]: [...t.boonDecks[deck], card] },
  };
}

/**
 * With 5 or 6 players, everyone but the player who just finished may build or buy between turns,
 * including the player about to roll.
 */
export const specialBuild = (t: Table): boolean =>
  t.seats.length > 4 && t.turn > 1 && t.dice === null;

/** Buying is a build: your own turn after the roll, or the special building phase. */
export function canBuyDev(t: Table, seat: number): boolean {
  if (t.devDeck.length === 0) return false;
  if (!specialBuild(t)) return seat === t.current && t.dice !== null;
  return seat !== (t.current + t.seats.length - 1) % t.seats.length;
}

export function buyDev(t: Table, seat: number): Table {
  const [card, ...rest] = t.devDeck;
  const s = t.seats[seat];
  if (card === undefined || s === undefined || !canBuyDev(t, seat)) return t;
  // between turns counts as the turn before, so the next player may use it straight away
  const bought = specialBuild(t) ? t.turn - 1 : t.turn;
  const dev = [...s.dev, { card, used: false, bought }];
  return { ...setSeat(t, seat, { dev }), devDeck: rest };
}

/** One card a turn, on your own turn, and never the one you just bought. */
export function canPlayDev(t: Table, seat: number, index: number): boolean {
  const dev = t.seats[seat]?.dev ?? [];
  const d = dev[index];
  if (d === undefined || d.used || d.card === 'victory_point') return false;
  return seat === t.current && d.bought !== t.turn && !dev.some((x) => x.played === t.turn);
}

/** Plays the card, or takes a play made this turn back. */
export function toggleDev(t: Table, seat: number, index: number): Table {
  const s = t.seats[seat];
  const d = s?.dev[index];
  if (s === undefined || d === undefined) return t;
  const undo = d.used && d.played === t.turn;
  if (!undo && !canPlayDev(t, seat, index)) return t;
  const next = {
    card: d.card,
    used: !undo,
    ...(d.bought === undefined ? {} : { bought: d.bought }),
  };
  return setSeat(t, seat, {
    dev: s.dev.map((x, k) => (k === index ? (undo ? next : { ...next, played: t.turn }) : x)),
  });
}

export const BOON_LIMIT = 4;

/** Using a progress card is for your own turn; over the limit anyone may shed one. */
export const canDropBoon = (t: Table, seat: number): boolean =>
  seat === t.current || (t.seats[seat]?.boons.length ?? 0) > BOON_LIMIT;

/** One roll per turn. In the expansion the event die moves the raiders or hands out cards. */
export function roll(t: Table, rng: Rng): Table {
  if (t.dice !== null) return t;
  const d6 = () => 1 + Math.floor(rng() * 6);
  const a = d6();
  const b = d6();
  const rolled = setSeat(t, t.current, { last: a + b });
  if (t.mode === 'base') return { ...rolled, dice: { a, b, event: null } };
  const face = d6();
  const event = face <= 3 ? 'sail' : (TRACKS[face - 4] as Track);
  let next: Table = { ...rolled, dice: { a, b, event } };
  if (event === 'sail') next = { ...next, raiders: t.raiders >= RAID_AT ? 1 : t.raiders + 1 };
  else {
    const got: number[] = [];
    for (const i of eligible(next, event, a)) {
      const drawn = drawBoon(next, i, event);
      if (drawn !== next) got.push(i);
      next = drawn;
    }
    if (got.length > 0) next = { ...next, got };
  }
  return next;
}

/** Leaves keys out; a stored table must not hold `undefined`. */
function without<T extends object, K extends keyof T>(x: T, ...keys: readonly K[]): Omit<T, K> {
  return Object.fromEntries(
    Object.entries(x).filter(([k]) => !(keys as readonly string[]).includes(k)),
  ) as Omit<T, K>;
}

export function nextTurn(t: Table): Table {
  return {
    ...without(t, 'got'),
    current: (t.current + 1) % t.seats.length,
    turn: t.turn + 1,
    dice: null,
    raiders: t.raiders >= RAID_AT ? 0 : t.raiders,
  };
}

/** Opens the closing screen. The device cannot see a win, so it only repeats who declared it. */
export const endTable = (t: Table, winner: number | null): Table => ({
  ...t,
  closing: { winner },
});

export const resumeTable = (t: Table): Table => without(t, 'closing');

/** Everyone on one side of the device, or every second player across the table. */
export const arrange = (t: Table, around: boolean): Table =>
  around ? { ...t, around } : without(t, 'around');

export interface Place {
  readonly seat: number;
  /** Equal points share a place. */
  readonly place: number;
}

/** From the first place down, by the points players entered; a declared winner comes first. */
export function standings(t: Table): Place[] {
  const winner = t.closing?.winner ?? null;
  const above = (a: number, b: number): boolean =>
    a === winner || (b !== winner && (t.seats[a]?.vp ?? 0) > (t.seats[b]?.vp ?? 0));
  const seats = t.seats.map((_, i) => i);
  return seats
    .map((seat) => ({
      seat,
      place: 1 + seats.filter((o) => o !== seat && above(o, seat)).length,
    }))
    .sort((a, b) => a.place - b.place || a.seat - b.seat);
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

/** What later versions added. A damaged extra is dropped: the cards in the table are worth more. */
function extras(x: Readonly<Record<string, unknown>>, seats: number) {
  const isSeat = (i: unknown): i is number =>
    typeof i === 'number' && Number.isInteger(i) && i >= 0 && i < seats;
  const { closing, got, around } = x;
  const winner = isObj(closing) ? closing['winner'] : undefined;
  return {
    ...(winner === null || isSeat(winner) ? { closing: { winner } } : {}),
    ...(Array.isArray(got) && got.length > 0 && got.every(isSeat) ? { got } : {}),
    ...(around === true ? { around } : {}),
  };
}

/** A stored table, or null when it is not one. */
export function parseTable(json: string): Table | null {
  try {
    const x: unknown = JSON.parse(json);
    if (!isObj(x) || (x['mode'] !== 'base' && x['mode'] !== 'expansion')) return null;
    const { seats, board, devDeck: dev, boonDecks } = x;
    if (!Array.isArray(seats) || seats.length < MIN_SEATS || seats.length > MAX_SEATS) return null;
    const whole = seats.every(
      (s) => isObj(s) && Array.isArray(s['dev']) && Array.isArray(s['boons']) && isObj(s['levels']),
    );
    if (!whole || !isObj(board) || !Array.isArray(board['hexes']) || !Array.isArray(dev))
      return null;
    const current = x['current'];
    if (!isObj(boonDecks) || typeof current !== 'number' || !(current in seats)) return null;
    const known = without(x, 'closing', 'got', 'around');
    return { ...known, ...extras(x, seats.length) } as unknown as Table;
  } catch {
    return null;
  }
}
