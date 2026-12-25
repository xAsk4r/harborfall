import { topologyFor } from './topology';
import { shipVictims } from './sea/rules';
import { SPECIAL_BUILD_SEATS } from './table/types';
import { TERRAIN_RESOURCE, handTotal, setAt, setupPhaseFor, setupSeat } from './state';
import {
  RESOURCES,
  type ErrorCode,
  type GameEvent,
  type GameState,
  type Hand,
  type Phase,
  type PlayerId,
  type PlayerState,
  type Resource,
} from './types';

export type Step = { readonly state: GameState; readonly events: readonly GameEvent[] };
export type StepResult = Step | { readonly error: { code: ErrorCode; message: string } };

export const fail = (code: ErrorCode, message: string): StepResult => ({
  error: { code, message },
});

export const COST = {
  road: { wood: 1, brick: 1, wool: 0, grain: 0, ore: 0 },
  settlement: { wood: 1, brick: 1, wool: 1, grain: 1, ore: 0 },
  city: { wood: 0, brick: 0, wool: 0, grain: 2, ore: 3 },
  ship: { wood: 1, brick: 0, wool: 1, grain: 0, ore: 0 },
  dev: { wood: 0, brick: 0, wool: 1, grain: 1, ore: 1 },
} as const satisfies Record<string, Hand>;

export function addHands(a: Hand, b: Hand, sign: 1 | -1): Hand {
  return {
    wood: a.wood + sign * b.wood,
    brick: a.brick + sign * b.brick,
    wool: a.wool + sign * b.wool,
    grain: a.grain + sign * b.grain,
    ore: a.ore + sign * b.ore,
  };
}

export const canPay = (have: Hand, cost: Hand): boolean =>
  RESOURCES.every((r) => have[r] >= cost[r]);

/** At a table the cards are real: the price is told, never checked. */
export const affords = (s: GameState, id: PlayerId, cost: Hand): boolean =>
  s.table !== undefined || canPay(player(s, id).hand, cost);

export const player = (s: GameState, id: PlayerId): PlayerState => s.players[id] as PlayerState;

export function withPlayer(state: GameState, id: PlayerId, p: PlayerState): GameState {
  return { ...state, players: setAt(state.players, id, p) };
}

export function changePhase(state: GameState, to: Phase, events: GameEvent[]): GameState {
  if (state.phase !== to) events.push({ type: 'phase_changed', from: state.phase, to });
  return { ...state, phase: to };
}

/** Closes one setup step (after its road or ship): the next seat, or the first roll. */
export function advanceSetup(state: GameState, events: GameEvent[]): GameState {
  const step = state.setup.step + 1;
  const seats = state.players.length;
  const last = step >= seats * 2;
  const seat = last ? 0 : setupSeat(step, seats);
  let next: GameState = {
    ...state,
    setup: { step, pendingRoadFrom: null },
    current: seat,
    ...(last ? { turnNumber: 1 } : {}),
  };
  next = changePhase(next, last ? 'roll' : setupPhaseFor(step, seats), events);
  events.push({ type: 'turn_started', player: seat });
  return next;
}

/** Moves `cost` from the player's hand to the bank. At a table the players do. */
export function payBank(state: GameState, id: PlayerId, cost: Hand): GameState {
  if (state.table !== undefined) return state;
  const p = player(state, id);
  return withPlayer({ ...state, bank: addHands(state.bank, cost, 1) }, id, {
    ...p,
    hand: addHands(p.hand, cost, -1),
  });
}

/**
 * Special building: with five or six seats, between turns, everyone but the player who just
 * finished may buy. The first turn follows nobody's.
 */
export const specialBuilder = (s: GameState, p: PlayerId): boolean =>
  s.table !== undefined &&
  s.players.length >= SPECIAL_BUILD_SEATS &&
  s.phase === 'roll' &&
  s.turnNumber > 1 &&
  p !== (s.current + s.players.length - 1) % s.players.length;

/** The seats that may build between two turns, in seat order; none at any other time. */
export const specialBuildSeats = (s: GameState): PlayerId[] =>
  s.players.map((_, i) => i as PlayerId).filter((p) => specialBuilder(s, p));

/** Why `p` may not buy anything now, or null when they may. */
export function buyBlock(
  s: GameState,
  p: PlayerId,
  message = 'cannot build now',
): StepResult | null {
  if (specialBuilder(s, p)) return null;
  if (s.phase !== 'main') return fail('WRONG_PHASE', message);
  if (p !== s.current) return fail('NOT_YOUR_TURN', 'not your turn');
  return null;
}

/** Where play stands once a question is answered: at a table some are asked between turns. */
export const turnPhase = (s: GameState): 'roll' | 'main' =>
  s.table !== undefined && s.lastRoll === null ? 'roll' : 'main';

/** A settlement may be placed on an empty vertex with no building on a neighbouring vertex. */
export function vertexFreeForSettlement(state: GameState, v: number): boolean {
  if (state.vertices[v] !== null) return false;
  return (topologyFor(state.board).vertexNeighbors[v] as readonly number[]).every(
    (n) => state.vertices[n] === null,
  );
}

/** Opponents with a building on the hex and at least one card (at a table: anyone may hold one). */
export function stealVictims(state: GameState, hex: number, thief: PlayerId): PlayerId[] {
  const found: PlayerId[] = [];
  for (const v of topologyFor(state.board).hexVertices[hex] as readonly number[]) {
    const b = state.vertices[v];
    if (b === null || b === undefined || b.owner === thief || found.includes(b.owner)) continue;
    const comm = state.exp?.commodities[b.owner];
    const extra = comm ? comm.fabric + comm.ingot + comm.scroll : 0; // expansion commodities
    if (state.table !== undefined || handTotal(player(state, b.owner).hand) + extra > 0)
      found.push(b.owner);
  }
  return found.sort((a, b) => a - b);
}

/** Whom the mover may rob: buildings by the robber, or ships by the pirate if it moved last. */
export const stealTargets = (state: GameState, thief: PlayerId): PlayerId[] =>
  state.sea?.robbed === 'pirate'
    ? shipVictims(state, state.sea.pirate, thief)
    : stealVictims(state, state.robber, thief);

/** After the robber or pirate moved: a card is stolen, or a table is told whose to draw from. */
export function afterThief(
  state: GameState,
  thief: PlayerId,
  then: Phase,
  events: GameEvent[],
): GameState {
  const victims = stealTargets(state, thief);
  if (victims.length === 0) return changePhase(state, then, events);
  if (state.table === undefined) return changePhase(state, 'steal', events);
  events.push({ type: 'rob_due', player: thief, victims, each: false });
  return changePhase(state, then, events);
}

/** Best bank ratio for giving `give`: 4, 3 with a generic harbor, 2 with the matching harbor. */
export function bankRatio(state: GameState, id: PlayerId, give: Resource): number {
  let ratio = 4;
  for (const h of state.board.harbors) {
    if (!h.vertices.some((v) => state.vertices[v]?.owner === id)) continue;
    if (h.type === 'generic') ratio = Math.min(ratio, 3);
    else if (h.type === give) ratio = Math.min(ratio, 2);
  }
  const x = state.exp; // expansion: Trade Winds this turn, and the caravan's hex resource
  if (x !== undefined) {
    if (id === state.current && x.turnFx.winds.includes(give)) ratio = 2;
    const hex = x.caravan?.owner === id ? state.board.hexes[x.caravan.hex] : undefined;
    if (hex !== undefined && TERRAIN_RESOURCE[hex.terrain] === give) ratio = 2;
  }
  return ratio;
}
