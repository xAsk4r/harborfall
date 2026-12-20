import { desertIndex, generateBoard } from './boardGen';
import { createExpansion } from './expansion/setup';
import { seedToState, shuffle } from './rng';
import { EDGE_COUNT, VERTEX_COUNT } from './topology';
import {
  RESOURCES,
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
export const PLAYER_COUNT = 4;

export const TERRAIN_RESOURCE: Record<Terrain, Resource | null> = {
  forest: 'wood',
  pasture: 'wool',
  fields: 'grain',
  hills: 'brick',
  mountains: 'ore',
  desert: null,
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

/** Seat taking setup step `step` (snake order 0,1,2,3,3,2,1,0). */
export function setupSeat(step: number): PlayerId {
  return (step < PLAYER_COUNT ? step : 2 * PLAYER_COUNT - 1 - step) as PlayerId;
}

export function setupPhaseFor(step: number): 'setup_forward' | 'setup_backward' {
  return step < PLAYER_COUNT ? 'setup_forward' : 'setup_backward';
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
}

/** Points needed to win (SPEC 11.1). */
export const victoryTarget = (state: GameState): number =>
  state.mode === 'expansion' ? 13 : VICTORY_POINTS_TO_WIN;

export function createGame(options: CreateGameOptions): GameState {
  const [board, rng1] = generateBoard(seedToState(options.seed));
  const expansion = options.mode === 'expansion';
  const bag: DevCard[] = expansion
    ? []
    : DEV_DECK_COMPOSITION.flatMap(([card, n]) => Array<DevCard>(n).fill(card));
  // expansion games have no deck, so no shuffle: the RNG is used by the board only
  const [devDeck, rng] = expansion ? [bag, rng1] : shuffle(rng1, bag);

  const bankHand = (): Hand => ({
    wood: BANK_PER_RESOURCE,
    brick: BANK_PER_RESOURCE,
    wool: BANK_PER_RESOURCE,
    grain: BANK_PER_RESOURCE,
    ore: BANK_PER_RESOURCE,
  });
  const players: PlayerState[] = Array.from({ length: PLAYER_COUNT }, () => ({
    hand: emptyHand(),
    devCards: [],
    newDevCards: [],
    piecesLeft: { settlement: 5, city: 4, road: 15 },
    knightsPlayed: 0,
  }));

  return {
    v: 1,
    rng,
    phase: 'setup_forward',
    current: 0,
    turnNumber: 0,
    setup: { step: 0, pendingRoadFrom: null },
    board,
    robber: desertIndex(board),
    vertices: Array.from({ length: VERTEX_COUNT }, () => null),
    edges: Array.from({ length: EDGE_COUNT }, () => null),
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
    ...(expansion ? { mode: 'expansion' as const, exp: createExpansion(PLAYER_COUNT) } : {}),
  };
}

/** Public victory points (hidden VP cards are added for the owner / at win check). */
export function victoryPoints(state: GameState, player: PlayerId): number {
  let vp = 0;
  for (const b of state.vertices) {
    if (b !== null && b.owner === player) vp += b.kind === 'city' ? 2 : 1;
  }
  if (state.exp !== undefined) {
    // no VP cards and no largest army in expansion mode; guardian medals count
    return vp + (state.awards.longestRoad === player ? 2 : 0) + (state.exp.medals[player] ?? 0);
  }
  const p = state.players[player] as PlayerState;
  vp += [...p.devCards, ...p.newDevCards].filter((c) => c === 'victory_point').length;
  if (state.awards.longestRoad === player) vp += 2;
  if (state.awards.largestArmy === player) vp += 2;
  return vp;
}
