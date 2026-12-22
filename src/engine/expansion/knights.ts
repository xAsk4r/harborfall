import { updateLongestRoad } from '../awards';
import { canPay, changePhase, fail, payBank, stealVictims, type StepResult } from '../core';
import { topologyFor } from '../topology';
import type { Action, GameEvent, GameState, PlayerId } from '../types';
import {
  ACTIVATE_COST,
  KNIGHTS_PER_LEVEL,
  KNIGHT_COST,
  type Knight,
  type KnightLevel,
} from './types';
import { X, knightAt, knightSpot, knightsOf, reachable, vertexEmpty, withExp } from './util';
import { isHidden, isSeaHex, withSea } from '../sea/rules';

type Of<T extends Action['type']> = Extract<Action, { type: T }>;

function guard(s: GameState, p: PlayerId): StepResult | null {
  if (s.phase !== 'main') return fail('WRONG_PHASE', 'cannot do that now');
  if (p !== s.current) return fail('NOT_YOUR_TURN', 'not your turn');
  return null;
}

const countAt = (s: GameState, p: PlayerId, level: number): number =>
  knightsOf(s, p).filter((k) => k.level === level).length;

const replace = (s: GameState, vertex: number, k: Knight | null): GameState =>
  withExp(s, {
    knights: X(s).knights.flatMap((x) => (x.vertex !== vertex ? [x] : k === null ? [] : [k])),
  });

export function buildKnight(s: GameState, a: Of<'build_knight'>): StepResult {
  const bad = guard(s, a.player);
  if (bad) return bad;
  if (!vertexEmpty(s, a.vertex)) return fail('OCCUPIED', 'that intersection is taken');
  if (!knightSpot(s, a.player, a.vertex))
    return fail('NOT_CONNECTED', 'a knight must stand next to one of your roads');
  if (countAt(s, a.player, 1) >= KNIGHTS_PER_LEVEL)
    return fail('NO_PIECES', 'no basic knights left');
  const me = s.players[a.player] as GameState['players'][number];
  if (!canPay(me.hand, KNIGHT_COST)) return fail('CANNOT_AFFORD', 'need wool + ore');
  let next = payBank(s, a.player, KNIGHT_COST);
  const knight: Knight = {
    vertex: a.vertex,
    owner: a.player,
    level: 1,
    active: false,
    locked: false,
    promoted: false,
  };
  next = withExp(next, { knights: [...X(next).knights, knight] });
  const events: GameEvent[] = [{ type: 'knight_built', player: a.player, vertex: a.vertex }];
  return { state: updateLongestRoad(next, events), events };
}

export function activateKnight(s: GameState, a: Of<'activate_knight'>): StepResult {
  const bad = guard(s, a.player);
  if (bad) return bad;
  const k = knightAt(s, a.vertex);
  if (k === null || k.owner !== a.player) return fail('EXPANSION_RULE', 'no knight of yours there');
  if (k.active) return fail('EXPANSION_RULE', 'already active');
  const me = s.players[a.player] as GameState['players'][number];
  if (!canPay(me.hand, ACTIVATE_COST)) return fail('CANNOT_AFFORD', 'need 1 grain');
  const next = replace(payBank(s, a.player, ACTIVATE_COST), a.vertex, {
    ...k,
    active: true,
    locked: true,
  });
  return {
    state: next,
    events: [{ type: 'knight_activated', player: a.player, vertex: a.vertex }],
  };
}

export function promoteKnight(s: GameState, a: Of<'promote_knight'>): StepResult {
  const bad = guard(s, a.player);
  if (bad) return bad;
  const k = knightAt(s, a.vertex);
  if (k === null || k.owner !== a.player) return fail('EXPANSION_RULE', 'no knight of yours there');
  if (k.level >= 3) return fail('EXPANSION_RULE', 'already the strongest');
  if (k.promoted) return fail('EXPANSION_RULE', 'promoted already this turn');
  const level = (k.level + 1) as KnightLevel;
  if (level === 3 && (X(s).improvements[a.player]?.council ?? 0) < 3)
    return fail('EXPANSION_RULE', 'council level 3 needed for the strongest knights');
  if (countAt(s, a.player, level) >= KNIGHTS_PER_LEVEL)
    return fail('NO_PIECES', 'no knights of that level left');
  const me = s.players[a.player] as GameState['players'][number];
  if (!canPay(me.hand, KNIGHT_COST)) return fail('CANNOT_AFFORD', 'need wool + ore');
  const next = replace(payBank(s, a.player, KNIGHT_COST), a.vertex, {
    ...k,
    level,
    promoted: true,
  });
  return {
    state: next,
    events: [{ type: 'knight_promoted', player: a.player, vertex: a.vertex, level }],
  };
}

/** The active knight that may act now (not activated this turn). */
function actor(s: GameState, p: PlayerId, v: number): Knight | StepResult {
  const k = knightAt(s, v);
  if (k === null || k.owner !== p) return fail('EXPANSION_RULE', 'no knight of yours there');
  if (!k.active) return fail('EXPANSION_RULE', 'the knight is not active');
  if (k.locked) return fail('EXPANSION_RULE', 'a knight cannot act the turn it was activated');
  return k;
}
const isKnight = (x: Knight | StepResult): x is Knight => 'vertex' in x;

/** Where a displaced knight may go: empty intersections its owner's roads connect to `from`. */
export function relocationOptions(s: GameState, owner: PlayerId, from: number): number[] {
  return [...reachable(s, owner, from)].filter((v) => vertexEmpty(s, v)).sort((x, y) => x - y);
}

/**
 * `foe` (already off the board) goes to a spot its roads reach from `at`: removed when there is
 * none, moved when there is one, and otherwise its owner chooses.
 */
export function displace(
  s: GameState,
  by: PlayerId,
  foe: Knight,
  at: number,
  events: GameEvent[],
): GameState {
  events.push({ type: 'knight_displaced', player: by, victim: foe.owner, at });
  const options = relocationOptions(s, foe.owner, at);
  if (options.length === 0) {
    events.push({ type: 'knight_relocated', player: foe.owner, from: at, to: null });
    return s;
  }
  if (options.length === 1) {
    const to = options[0] as number;
    events.push({ type: 'knight_relocated', player: foe.owner, from: at, to });
    return withExp(s, { knights: [...X(s).knights, { ...foe, vertex: to }] });
  }
  const next = withExp(s, {
    choice: { kind: 'relocate', owner: foe.owner, from: at, knight: foe, options },
    resume: 'main',
  });
  return changePhase(next, 'exp_choice', events);
}

/** Promotes the knight at `v` by one level with the normal limits, free of cost; null if not allowed. */
export function promoteFree(s: GameState, p: PlayerId, v: number): GameState | null {
  const k = knightAt(s, v);
  if (k === null || k.owner !== p || k.level >= 3 || k.promoted) return null;
  const level = (k.level + 1) as KnightLevel;
  if (level === 3 && (X(s).improvements[p]?.council ?? 0) < 3) return null;
  if (countAt(s, p, level) >= KNIGHTS_PER_LEVEL) return null;
  return replace(s, v, { ...k, level, promoted: true });
}

export function moveKnight(s: GameState, a: Of<'move_knight'>): StepResult {
  const bad = guard(s, a.player);
  if (bad) return bad;
  const k = actor(s, a.player, a.from);
  if (!isKnight(k)) return k;
  if (a.to === a.from || !reachable(s, a.player, a.from).has(a.to))
    return fail('NOT_CONNECTED', 'your roads do not lead there');
  if (s.vertices[a.to] !== null) return fail('OCCUPIED', 'a building stands there');
  const foe = knightAt(s, a.to);
  if (foe !== null && (foe.owner === a.player || foe.level >= k.level))
    return fail('EXPANSION_RULE', 'only a strictly weaker enemy knight can be displaced');

  const events: GameEvent[] = [{ type: 'knight_moved', player: a.player, from: a.from, to: a.to }];
  let next = replace(s, a.from, null);
  next = withExp(next, {
    knights: [
      ...X(next).knights.filter((x) => x.vertex !== a.to),
      { ...k, vertex: a.to, active: false },
    ],
  });
  if (foe !== null) next = displace(next, a.player, foe, a.to, events);
  return { state: updateLongestRoad(next, events), events };
}

export function chaseRobber(s: GameState, a: Of<'chase_robber'>): StepResult {
  const bad = guard(s, a.player);
  if (bad) return bad;
  if (!X(s).attacked) return fail('EXPANSION_RULE', 'the robber is locked until the first attack');
  const k = actor(s, a.player, a.from);
  if (!isKnight(k)) return k;
  if (!(topologyFor(s.board).vertexHexes[a.from] as readonly number[]).includes(s.robber))
    return fail('EXPANSION_RULE', 'the robber is not next to this knight');
  if (a.hex === s.robber || a.hex < 0 || a.hex >= s.board.hexes.length)
    return fail('BAD_ROBBER_MOVE', 'robber must move to a different hex');
  if (s.sea !== undefined && (isSeaHex(s, a.hex) || isHidden(s, a.hex)))
    return fail('BAD_ROBBER_MOVE', 'the robber stays on known land');
  const events: GameEvent[] = [{ type: 'robber_moved', player: a.player, hex: a.hex }];
  let next = replace({ ...s, robber: a.hex, robberReturn: 'main' }, a.from, {
    ...k,
    active: false,
  });
  if (next.sea !== undefined) next = withSea(next, { robbed: 'robber' });
  next = changePhase(
    next,
    stealVictims(next, a.hex, a.player).length > 0 ? 'steal' : 'main',
    events,
  );
  return { state: next, events };
}
