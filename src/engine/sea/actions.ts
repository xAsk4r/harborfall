import { at } from './at';
/** The module's own actions: ships, the pirate and gold picks. */
import { updateLongestRoad } from '../awards';
import { afterFreePiece } from '../build';
import {
  COST,
  advanceSetup,
  canPay,
  changePhase,
  fail,
  payBank,
  player,
  type StepResult,
} from '../core';
import { topologyFor } from '../topology';
import { setAt } from '../state';
import type { Action, GameEvent, GameState } from '../types';
import { afterPick } from './hooks';
import {
  S,
  checkLift,
  checkShip,
  lifted,
  pirateTargets,
  shipSpot,
  shipVictims,
  withSea,
} from './rules';

type Of<T extends Action['type']> = Extract<Action, { type: T }>;

const place = (s: GameState, edge: number, owner: Of<'build_ship'>['player']): GameState =>
  withSea(s, { ships: setAt(S(s).ships, edge, owner) });

export function placeSetupShip(s: GameState, a: Of<'place_setup_ship'>): StepResult {
  if (s.phase !== 'setup_forward' && s.phase !== 'setup_backward')
    return fail('WRONG_PHASE', 'not in setup');
  if (a.player !== s.current) return fail('NOT_YOUR_TURN', 'not your turn');
  const from = s.setup.pendingRoadFrom;
  if (from === null) return fail('WRONG_PHASE', 'place a settlement first');
  if (!at(topologyFor(s.board).vertexEdges, from).includes(a.edge))
    return fail('NOT_CONNECTED', 'the ship must touch the settlement just placed');
  const bad = shipSpot(s, a.player, a.edge);
  if (bad) return { error: bad };
  const events: GameEvent[] = [{ type: 'setup_ship_placed', player: a.player, edge: a.edge }];
  return { state: advanceSetup(place(s, a.edge, a.player), events), events };
}

export function buildShip(s: GameState, a: Of<'build_ship'>): StepResult {
  const free = s.phase === 'road_building';
  if (!free && s.phase !== 'main') return fail('WRONG_PHASE', 'cannot build now');
  if (a.player !== s.current) return fail('NOT_YOUR_TURN', 'not your turn');
  if (free && S(s).roadsOnly) return fail('OCCUPIED', 'only a road may be placed now');
  const bad = checkShip(s, a.player, a.edge);
  if (bad) return { error: bad };
  if (!free && !canPay(player(s, a.player).hand, COST.ship))
    return fail('CANNOT_AFFORD', 'need wood + wool');
  const events: GameEvent[] = [{ type: 'ship_built', player: a.player, edge: a.edge }];
  let next = place(s, a.edge, a.player);
  next = withSea(next, { built: [...S(next).built, a.edge] });
  if (!free) next = payBank(next, a.player, COST.ship);
  next = updateLongestRoad(next, events);
  if (free) next = afterFreePiece(next, events);
  return { state: next, events };
}

export function moveShip(s: GameState, a: Of<'move_ship'>): StepResult {
  if (s.phase !== 'main') return fail('WRONG_PHASE', 'cannot move a ship now');
  if (a.player !== s.current) return fail('NOT_YOUR_TURN', 'not your turn');
  const bad = checkLift(s, a.player, a.from);
  if (bad) return { error: bad };
  if (a.to === a.from) return fail('OCCUPIED', 'the ship is already there');
  const without = lifted(s, a.from);
  const dest = checkShip(without, a.player, a.to);
  if (dest) return { error: dest };
  const events: GameEvent[] = [{ type: 'ship_moved', player: a.player, from: a.from, to: a.to }];
  const next = withSea(place(without, a.to, a.player), { moved: true });
  return { state: updateLongestRoad(next, events), events };
}

export function movePirate(s: GameState, a: Of<'move_pirate'>): StepResult {
  if (s.phase !== 'move_robber') return fail('WRONG_PHASE', 'cannot move the pirate now');
  if (a.player !== s.current) return fail('NOT_YOUR_TURN', 'not your turn');
  if (!pirateTargets(s).includes(a.hex))
    return fail('BAD_ROBBER_MOVE', 'the pirate must sail to another sea hex');
  const events: GameEvent[] = [{ type: 'pirate_moved', player: a.player, hex: a.hex }];
  let next = withSea(s, { pirate: a.hex, robbed: 'pirate' });
  next = changePhase(
    next,
    shipVictims(next, a.hex, a.player).length > 0 ? 'steal' : next.robberReturn,
    events,
  );
  return { state: next, events };
}

export function chasePirate(s: GameState, a: Of<'chase_pirate'>): StepResult {
  const x = s.exp;
  if (x === undefined) return fail('WRONG_PHASE', 'that action exists only in expansion mode');
  if (s.phase !== 'main') return fail('WRONG_PHASE', 'cannot do that now');
  if (a.player !== s.current) return fail('NOT_YOUR_TURN', 'not your turn');
  if (!x.attacked) return fail('EXPANSION_RULE', 'the pirate is locked until the first attack');
  const k = x.knights.find((n) => n.vertex === a.from);
  if (k === undefined || k.owner !== a.player || !k.active || k.locked)
    return fail('EXPANSION_RULE', 'no knight of yours there can act');
  if (!at(topologyFor(s.board).hexVertices, S(s).pirate).includes(a.from))
    return fail('EXPANSION_RULE', 'the pirate is not next to this knight');
  if (!pirateTargets(s).includes(a.hex))
    return fail('BAD_ROBBER_MOVE', 'the pirate must sail to another sea hex');
  const events: GameEvent[] = [{ type: 'pirate_moved', player: a.player, hex: a.hex }];
  let next: GameState = withSea(
    {
      ...s,
      robberReturn: 'main',
      exp: { ...x, knights: x.knights.map((n) => (n === k ? { ...n, active: false } : n)) },
    },
    { pirate: a.hex, robbed: 'pirate' },
  );
  next = changePhase(
    next,
    shipVictims(next, a.hex, a.player).length > 0 ? 'steal' : 'main',
    events,
  );
  return { state: next, events };
}

export function pickGold(s: GameState, a: Of<'pick_gold'>): StepResult {
  if (s.phase !== 'gold') return fail('WRONG_PHASE', 'no gold to pick');
  if (S(s).gold[0] !== a.player) return fail('NOT_YOUR_TURN', 'not your pick');
  if (s.bank[a.resource] < 1) return fail('BANK_EMPTY', 'bank has none of that resource');
  const me = player(s, a.player);
  const events: GameEvent[] = [{ type: 'gold_picked', player: a.player, resource: a.resource }];
  const next: GameState = {
    ...s,
    bank: { ...s.bank, [a.resource]: s.bank[a.resource] - 1 },
    players: setAt(s.players, a.player, {
      ...me,
      hand: { ...me.hand, [a.resource]: me.hand[a.resource] + 1 },
    }),
  };
  return { state: afterPick(next, events), events };
}
