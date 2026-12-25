import { desertIndex, generateBoard } from './boardGen';
import { createExpansion } from './expansion/setup';
import { createSea, newSea, type NewSea } from './sea/setup';
import type { SeaMap } from './sea/mapFormat';
import { ISLAND_BONUS_VP } from './sea/types';
import { CAPITAL_BONUS, CARAVAN_VP } from './expansion/types';
import { seedToState, shuffle } from './rng';
import { dealBoard } from './table/board';
import { TABLE_MAPS } from './table/maps';
import { MAX_SEATS, MIN_SEATS, SPECIAL_BUILD_SEATS, type TableOptions } from './table/types';
import { topologyFor } from './topology';
import {
  RESOURCES,
  type Board,
  type DevCard,
  type GameMode,
  type GameState,
  type Hand,
  type PlayerId,
  type PlayerState,
  type Resource,
  type Terrain,
} from './types';

export const VICTORY_POINTS_TO_WIN = 10;
export const BANK_PER_RESOURCE = 19;
/** Seats of a bot game. A table has 2 to 6: use `seatsOf(state)`. */
export const PLAYER_COUNT = 4;

export const TERRAIN_RESOURCE: Record<Terrain, Resource | null> = {
  forest: 'wood',
  pasture: 'wool',
  fields: 'grain',
  hills: 'brick',
  mountains: 'ore',
  desert: null,
  sea: null,
  gold: null,
  unknown: null,
};

export function emptyHand(): Hand {
  return { wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 };
}

export function handTotal(h: Hand): number {
  return RESOURCES.reduce((n, r) => n + h[r], 0);
}

export function setAt<T>(arr: readonly T[], i: number, v: T): T[] {
  const out = arr.slice();
  out[i] = v;
  return out;
}

export const seatsOf = (state: { readonly players: readonly unknown[] }): PlayerId[] =>
  state.players.map((_, i) => i as PlayerId);

/** Every seat once, in turn order from `first`. */
export const turnOrder = (state: GameState, first: PlayerId): PlayerId[] =>
  seatsOf(state).map((i) => ((first + i) % state.players.length) as PlayerId);

/** Seat taking setup step `step` (snake order: 0,1,2,3,3,2,1,0 for four seats). */
export function setupSeat(step: number, seats: number): PlayerId {
  return (step < seats ? step : 2 * seats - 1 - step) as PlayerId;
}

export function setupPhaseFor(step: number, seats: number): 'setup_forward' | 'setup_backward' {
  return step < seats ? 'setup_forward' : 'setup_backward';
}

const DEV_DECK_COMPOSITION: readonly (readonly [DevCard, number])[] = [
  ['knight', 14],
  ['victory_point', 5],
  ['road_building', 2],
  ['year_of_plenty', 2],
  ['monopoly', 2],
];

export interface CreateGameOptions {
  readonly seed: number;
  /** Defaults to 'base'. Expansion games carry `mode` and `exp`; base games carry neither. */
  readonly mode?: GameMode;
  /** A map id turns the seafaring module on (SPEC 15). */
  readonly map?: string;
  /** Friends around one screen with real cards (SPEC 19). Not together with `map`. */
  readonly table?: TableOptions;
}

/** Points needed to win (SPEC 11.1). */
export const victoryTarget = (state: GameState): number =>
  state.sea?.target ?? (state.mode === 'expansion' ? 13 : VICTORY_POINTS_TO_WIN);

export function createGame(options: CreateGameOptions): GameState {
  const seeded = seedToState(options.seed);
  const { map, table } = options;
  const seats = table?.seats ?? PLAYER_COUNT;
  if (table !== undefined && (!Number.isInteger(seats) || seats < MIN_SEATS || seats > MAX_SEATS))
    throw new Error(`a table has ${MIN_SEATS} to ${MAX_SEATS} seats`);
  // with a map the board comes from its data; the seed only places the hidden hexes (below)
  const [board, rng1] =
    table !== undefined
      ? dealBoard(
          table.hexes ?? (seats >= SPECIAL_BUILD_SEATS ? 30 : 19),
          table.islands === true,
          seeded,
        )
      : map === undefined
        ? generateBoard(seeded)
        : [null, seeded];
  const expansion = options.mode === 'expansion';
  // expansion games have no development deck; they shuffle the progress decks instead. A table has
  // neither: its cards are real
  const [devDeck, rng] =
    expansion || table !== undefined
      ? [[] as DevCard[], rng1]
      : shuffle(
          rng1,
          DEV_DECK_COMPOSITION.flatMap(([card, n]) => Array<DevCard>(n).fill(card)),
        );
  const [exp, rng2] = expansion ? createExpansion(seats, rng, table === undefined) : [null, rng];
  const sea: NewSea | null =
    map !== undefined
      ? createSea(map, expansion, rng2)
      : table?.islands === true && board !== null
        ? tableSea(board, seats, expansion, rng2)
        : null;
  const played = sea?.board ?? (board as NonNullable<typeof board>);
  const rngOut = sea?.rng ?? rng2;

  const bankHand = (): Hand => ({
    wood: BANK_PER_RESOURCE,
    brick: BANK_PER_RESOURCE,
    wool: BANK_PER_RESOURCE,
    grain: BANK_PER_RESOURCE,
    ore: BANK_PER_RESOURCE,
  });
  const players: PlayerState[] = Array.from({ length: seats }, () => ({
    hand: emptyHand(),
    devCards: [],
    newDevCards: [],
    piecesLeft: { settlement: 5, city: 4, road: 15 },
    knightsPlayed: 0,
  }));

  const topo = topologyFor(played);
  return {
    v: 1,
    rng: rngOut,
    phase: 'setup_forward',
    current: 0,
    turnNumber: 0,
    setup: { step: 0, pendingRoadFrom: null },
    board: played,
    robber: sea?.robber ?? desertIndex(played),
    vertices: Array.from({ length: topo.vertexPos.length }, () => null),
    edges: Array.from({ length: topo.edgeVertices.length }, () => null),
    bank: bankHand(),
    devDeck,
    players,
    lastRoll: null,
    discardsOwed: players.map(() => 0),
    winner: null,
    devPlayed: false,
    awards: { longestRoad: null, largestArmy: null },
    trade: null,
    freeRoads: 0,
    robberReturn: 'main',
    ...(exp !== null ? { mode: 'expansion' as const, exp } : {}),
    ...(sea !== null ? { sea: sea.sea } : {}),
    ...(table !== undefined ? { table: { points: players.map(() => 0) } } : {}),
  };
}

/** Everyone starts on the main island, so it is home to all from the first move. */
function tableSea(board: Board, seats: number, expansion: boolean, rng: number): NewSea {
  const map = TABLE_MAPS[board.map as string] as SeaMap;
  const sea = newSea(map, topologyFor(board), seats, expansion);
  return {
    board,
    robber: desertIndex(board),
    rng,
    sea: { ...sea, home: sea.home.map(() => map.startIslands) },
  };
}

/** Public victory points (hidden VP cards are added for the owner / at win check). */
export function victoryPoints(state: GameState, player: PlayerId): number {
  // island bonuses (sea module) count in both modes, and so do the points a table added
  let vp =
    ISLAND_BONUS_VP * (state.sea?.bonus[player]?.length ?? 0) + (state.table?.points[player] ?? 0);
  for (const b of state.vertices) {
    if (b !== null && b.owner === player) vp += b.kind === 'city' ? 2 : 1;
  }
  if (state.exp !== undefined) {
    // no development cards and no largest army; medals, VP progress cards, caravan, capitals count
    const x = state.exp;
    const capitals = Object.values(x.metropolis).filter(
      (v) => v !== null && state.vertices[v]?.owner === player,
    ).length;
    return (
      vp +
      (state.awards.longestRoad === player ? 2 : 0) +
      (x.medals[player] ?? 0) +
      (x.boonVp[player]?.length ?? 0) +
      (x.caravan?.owner === player ? CARAVAN_VP : 0) +
      CAPITAL_BONUS * capitals
    );
  }
  const p = state.players[player] as PlayerState;
  vp += [...p.devCards, ...p.newDevCards].filter((c) => c === 'victory_point').length;
  if (state.awards.longestRoad === player) vp += 2;
  if (state.awards.largestArmy === player) vp += 2;
  return vp;
}
