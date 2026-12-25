import { updateLongestRoad } from '../awards';
import { fail, type StepResult } from '../core';
import { seatsOf, setAt, turnOrder } from '../state';
import type { GameEvent, GameState, PlayerId } from '../types';
import { anyDeck } from './deck';
import { X, withExp } from './util';

const isMetropolis = (s: GameState, v: number): boolean =>
  Object.values(X(s).metropolis).includes(v);

/** Cities on the board, metropolises included. */
export const raiderStrength = (s: GameState): number =>
  s.vertices.filter((b) => b !== null && b.kind === 'city').length;

/** Total strength of each player's active knights. */
export function contributions(s: GameState): number[] {
  const out = s.players.map(() => 0);
  for (const k of X(s).knights) if (k.active) out[k.owner] = (out[k.owner] as number) + k.level;
  return out;
}

/** Cities the raiders could take from `p` (a metropolis is never pillaged). */
export function pillageable(s: GameState, p: PlayerId): number[] {
  const out: number[] = [];
  s.vertices.forEach((b, v) => {
    if (b !== null && b.owner === p && b.kind === 'city' && !isMetropolis(s, v)) out.push(v);
  });
  return out;
}

/** City -> settlement (its rampart is destroyed). With no settlement piece left the city is removed. */
export function pillageCity(
  s: GameState,
  p: PlayerId,
  vertex: number,
  events: GameEvent[],
): GameState {
  const me = s.players[p] as GameState['players'][number];
  const hasPiece = me.piecesLeft.settlement > 0;
  const vertices = setAt(
    s.vertices,
    vertex,
    hasPiece ? { owner: p, kind: 'settlement' as const } : null,
  );
  const players = s.players.map((pl, i) =>
    i === p
      ? {
          ...pl,
          piecesLeft: {
            ...pl.piecesLeft,
            city: pl.piecesLeft.city + 1,
            settlement: pl.piecesLeft.settlement - (hasPiece ? 1 : 0),
          },
        }
      : pl,
  );
  events.push({ type: 'city_pillaged', player: p, vertex });
  const x = X(s);
  const next = {
    ...s,
    vertices,
    players,
    exp: { ...x, ramparts: x.ramparts.filter((v) => v !== vertex) },
  };
  // a removed building may have joined a road to a ship, or cut a road in two
  return next.sea === undefined && next.table === undefined
    ? next
    : updateLongestRoad(next, events);
}

/**
 * Resolves the raiders' landing (SPEC 11.1 rule 7). May leave a `pillage` choice pending.
 * Always resets the ship, turns every knight over and unlocks the robber.
 */
export function resolveAttack(s: GameState, events: GameEvent[]): GameState {
  const strength = raiderStrength(s);
  const contrib = contributions(s);
  const defense = contrib.reduce((a, b) => a + b, 0);
  const defended = defense >= strength; // ties favour the defenders
  events.push({ type: 'raiders_attack', strength, defense, defended });
  if (s.table !== undefined) events.push({ type: 'raid_shares', shares: contrib });
  let next = s;
  const queue: PlayerId[] = [];

  if (defended) {
    const top = Math.max(...contrib);
    const leaders = seatsOf(s).filter((p) => top > 0 && contrib[p] === top);
    if (leaders.length === 1) {
      const p = leaders[0] as PlayerId;
      next = withExp(next, { medals: setAt(X(next).medals, p, (X(next).medals[p] as number) + 1) });
      events.push({ type: 'guardian_awarded', player: p });
    } else if (leaders.length > 1 && s.table !== undefined) {
      for (const player of turnOrder(s, s.current))
        if (leaders.includes(player)) events.push({ type: 'boon_due', player, track: null });
    } else if (leaders.length > 1 && anyDeck(next)) {
      // tied leaders each draw from a deck of their choice, in turn order
      const queue = turnOrder(s, s.current)
        .filter((p) => leaders.includes(p))
        .map((player) => ({ player, task: 'draw' as const }));
      next = withExp(next, { choice: { kind: 'boon', queue } });
    }
  } else {
    // players with no pillageable city are immune and ignored when finding the weakest
    const candidates = seatsOf(s).filter((p) => pillageable(next, p).length > 0);
    const low = Math.min(...candidates.map((p) => contrib[p] as number));
    for (const p of candidates.filter((c) => contrib[c] === low)) {
      const options = pillageable(next, p);
      if (options.length === 1) next = pillageCity(next, p, options[0] as number, events);
      else queue.push(p);
    }
  }

  next = withExp(next, {
    raiders: 0,
    attacked: true,
    knights: X(next).knights.map((k) => ({ ...k, active: false })),
  });
  events.push({ type: 'knights_deactivated' });
  if (queue.length > 0)
    next = withExp(next, { choice: { kind: 'pillage', queue }, resume: 'production' });
  return next;
}

/** The affected player chooses which of their cities the raiders take. */
export function pillageAction(
  s: GameState,
  a: { player: PlayerId; vertex: number },
  after: (s: GameState, events: GameEvent[]) => GameState,
): StepResult {
  const c = X(s).choice;
  if (s.phase !== 'exp_choice' || c === null || c.kind !== 'pillage')
    return fail('WRONG_PHASE', 'no city to give up');
  if (c.queue[0] !== a.player) return fail('NOT_YOUR_TURN', 'not your choice');
  if (!pillageable(s, a.player).includes(a.vertex))
    return fail('BAD_CHOICE', 'choose one of your cities (not a metropolis)');
  const events: GameEvent[] = [];
  let next = pillageCity(s, a.player, a.vertex, events);
  const rest = c.queue.slice(1);
  next = withExp(next, { choice: rest.length > 0 ? { kind: 'pillage', queue: rest } : null });
  if (rest.length === 0) next = after(next, events);
  return { state: next, events };
}
