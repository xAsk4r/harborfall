import { parseAction } from './actions';
import { nextInt, rollDie } from './rng';
import {
  PLAYER_COUNT,
  TERRAIN_RESOURCE,
  VICTORY_POINTS_TO_WIN,
  handTotal,
  setAt,
  setupPhaseFor,
  setupSeat,
  victoryPoints,
} from './state';
import { TOPOLOGY } from './topology';
import {
  RESOURCES,
  type Action,
  type ApplyResult,
  type ErrorCode,
  type GameEvent,
  type GameState,
  type Hand,
  type Phase,
  type PlayerId,
  type PlayerState,
  type Resource,
} from './types';

type Step = { readonly state: GameState; readonly events: readonly GameEvent[] };
type StepResult = Step | { readonly error: { code: ErrorCode; message: string } };

const fail = (code: ErrorCode, message: string): StepResult => ({ error: { code, message } });

// ---------- shared helpers (also used by legal.ts) ----------

/** A settlement may be placed on an empty vertex with no building on a neighbouring vertex. */
export function vertexFreeForSettlement(state: GameState, v: number): boolean {
  if (state.vertices[v] !== null) return false;
  return (TOPOLOGY.vertexNeighbors[v] as readonly number[]).every(
    (n) => state.vertices[n] === null,
  );
}

/** Opponents with a building on the hex and at least one card. */
export function stealVictims(state: GameState, hex: number, thief: PlayerId): PlayerId[] {
  const found: PlayerId[] = [];
  for (const v of TOPOLOGY.hexVertices[hex] as readonly number[]) {
    const b = state.vertices[v];
    if (b === null || b === undefined || b.owner === thief || found.includes(b.owner)) continue;
    if (handTotal((state.players[b.owner] as PlayerState).hand) > 0) found.push(b.owner);
  }
  return found.sort((a, b) => a - b);
}

function withPlayer(state: GameState, id: PlayerId, p: PlayerState): GameState {
  return { ...state, players: setAt(state.players, id, p) };
}

function changePhase(state: GameState, to: Phase, events: GameEvent[]): GameState {
  if (state.phase !== to) events.push({ type: 'phase_changed', from: state.phase, to });
  return { ...state, phase: to };
}

function addHands(a: Hand, b: Hand, sign: 1 | -1): Hand {
  return {
    wood: a.wood + sign * b.wood,
    brick: a.brick + sign * b.brick,
    wool: a.wool + sign * b.wool,
    grain: a.grain + sign * b.grain,
    ore: a.ore + sign * b.ore,
  };
}

// ---------- setup ----------

function placeSetupSettlement(
  state: GameState,
  a: Extract<Action, { type: 'place_setup_settlement' }>,
): StepResult {
  if (state.phase !== 'setup_forward' && state.phase !== 'setup_backward')
    return fail('WRONG_PHASE', 'not in setup');
  if (a.player !== state.current) return fail('NOT_YOUR_TURN', 'not your turn');
  if (state.setup.pendingRoadFrom !== null)
    return fail('WRONG_PHASE', 'place your road before another settlement');
  if (state.vertices[a.vertex] !== null) return fail('OCCUPIED', 'vertex occupied');
  if (!vertexFreeForSettlement(state, a.vertex))
    return fail('DISTANCE_RULE', 'too close to another settlement');
  const me = state.players[a.player] as PlayerState;
  if (me.piecesLeft.settlement <= 0) return fail('NO_PIECES', 'no settlements left');

  const events: GameEvent[] = [
    { type: 'setup_settlement_placed', player: a.player, vertex: a.vertex },
  ];
  let hand = me.hand;
  let bank = state.bank;
  if (state.phase === 'setup_backward') {
    const gained: Hand = { wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 };
    for (const h of TOPOLOGY.vertexHexes[a.vertex] as readonly number[]) {
      const res = TERRAIN_RESOURCE[state.board.hexes[h]?.terrain ?? 'desert'];
      if (res !== null && bank[res] - gained[res] > 0) gained[res] += 1;
    }
    hand = addHands(hand, gained, 1);
    bank = addHands(bank, gained, -1);
    events.push({ type: 'setup_resources_granted', player: a.player, resources: gained });
  }
  const next = withPlayer(
    {
      ...state,
      bank,
      vertices: setAt(state.vertices, a.vertex, { owner: a.player, kind: 'settlement' as const }),
      setup: { ...state.setup, pendingRoadFrom: a.vertex },
    },
    a.player,
    { ...me, hand, piecesLeft: { ...me.piecesLeft, settlement: me.piecesLeft.settlement - 1 } },
  );
  return { state: next, events };
}

function placeSetupRoad(
  state: GameState,
  a: Extract<Action, { type: 'place_setup_road' }>,
): StepResult {
  if (state.phase !== 'setup_forward' && state.phase !== 'setup_backward')
    return fail('WRONG_PHASE', 'not in setup');
  if (a.player !== state.current) return fail('NOT_YOUR_TURN', 'not your turn');
  const from = state.setup.pendingRoadFrom;
  if (from === null) return fail('WRONG_PHASE', 'place a settlement first');
  if (state.edges[a.edge] !== null) return fail('OCCUPIED', 'edge occupied');
  if (!(TOPOLOGY.vertexEdges[from] as readonly number[]).includes(a.edge))
    return fail('NOT_CONNECTED', 'road must touch the settlement just placed');
  const me = state.players[a.player] as PlayerState;
  if (me.piecesLeft.road <= 0) return fail('NO_PIECES', 'no roads left');

  const events: GameEvent[] = [{ type: 'setup_road_placed', player: a.player, edge: a.edge }];
  let next = withPlayer({ ...state, edges: setAt(state.edges, a.edge, a.player) }, a.player, {
    ...me,
    piecesLeft: { ...me.piecesLeft, road: me.piecesLeft.road - 1 },
  });
  const step = state.setup.step + 1;
  if (step >= PLAYER_COUNT * 2) {
    next = { ...next, setup: { step, pendingRoadFrom: null }, current: 0, turnNumber: 1 };
    next = changePhase(next, 'roll', events);
    events.push({ type: 'turn_started', player: 0 });
  } else {
    const seat = setupSeat(step);
    next = { ...next, setup: { step, pendingRoadFrom: null }, current: seat };
    next = changePhase(next, setupPhaseFor(step), events);
    events.push({ type: 'turn_started', player: seat });
  }
  return { state: next, events };
}

// ---------- dice & production ----------

function produce(state: GameState, total: number, events: GameEvent[]): GameState {
  // owed[player][resource]
  const owed: Hand[] = state.players.map(() => ({ wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 }));
  state.board.hexes.forEach((hex, h) => {
    if (hex.token !== total || h === state.robber) return;
    const res = TERRAIN_RESOURCE[hex.terrain];
    if (res === null) return;
    for (const v of TOPOLOGY.hexVertices[h] as readonly number[]) {
      const b = state.vertices[v];
      if (b === null || b === undefined) continue;
      (owed[b.owner] as Hand)[res] += b.kind === 'city' ? 2 : 1;
    }
  });

  let bank = state.bank;
  let players = state.players;
  const pay = (res: Resource, id: PlayerId, amount: number): void => {
    const p = players[id] as PlayerState;
    players = setAt(players, id, { ...p, hand: { ...p.hand, [res]: p.hand[res] + amount } });
    bank = { ...bank, [res]: bank[res] - amount };
    events.push({ type: 'resources_produced', player: id, resource: res, amount });
  };

  for (const res of RESOURCES) {
    const owedBy = owed.map((h) => h[res]);
    const sum = owedBy.reduce((a, b) => a + b, 0);
    if (sum === 0) continue;
    if (bank[res] >= sum) {
      owedBy.forEach((n, id) => n > 0 && pay(res, id as PlayerId, n));
      continue;
    }
    const claimants = owedBy.flatMap((n, id) => (n > 0 ? [id] : []));
    if (claimants.length === 1) {
      const id = claimants[0] as PlayerId;
      const amount = bank[res];
      if (amount > 0) {
        pay(res, id, amount);
        events.push({ type: 'bank_partial_payout', resource: res, player: id, amount });
        continue;
      }
    }
    events.push({ type: 'production_blocked', resource: res, owed: sum });
  }
  return { ...state, bank, players };
}

function rollDice(state: GameState, a: Extract<Action, { type: 'roll_dice' }>): StepResult {
  if (state.phase !== 'roll') return fail('WRONG_PHASE', 'cannot roll now');
  if (a.player !== state.current) return fail('NOT_YOUR_TURN', 'not your turn');
  const [d1, r1] = rollDie(state.rng);
  const [d2, r2] = rollDie(r1);
  const total = d1 + d2;
  const events: GameEvent[] = [{ type: 'dice_rolled', player: a.player, dice: [d1, d2] }];
  let next: GameState = { ...state, rng: r2, lastRoll: [d1, d2] };

  if (total !== 7) {
    next = produce(next, total, events);
    next = changePhase(next, 'main', events);
    return { state: next, events };
  }
  const owes = state.players.map((p) => {
    const n = handTotal(p.hand);
    return n > 7 ? Math.floor(n / 2) : 0;
  });
  next = { ...next, discardsOwed: owes };
  next = changePhase(next, owes.some((n) => n > 0) ? 'discard' : 'move_robber', events);
  return { state: next, events };
}

// ---------- robber flow ----------

function discard(state: GameState, a: Extract<Action, { type: 'discard' }>): StepResult {
  if (state.phase !== 'discard') return fail('WRONG_PHASE', 'no discard pending');
  const owes = state.discardsOwed[a.player] ?? 0;
  if (owes <= 0) return fail('BAD_DISCARD', 'you owe no discard');
  const me = state.players[a.player] as PlayerState;
  if (handTotal(a.cards) !== owes) return fail('BAD_DISCARD', `must discard exactly ${owes}`);
  if (RESOURCES.some((r) => a.cards[r] > me.hand[r]))
    return fail('BAD_DISCARD', 'not enough cards');

  const events: GameEvent[] = [{ type: 'player_discarded', player: a.player, count: owes }];
  let next = withPlayer(
    {
      ...state,
      bank: addHands(state.bank, a.cards, 1),
      discardsOwed: setAt(state.discardsOwed, a.player, 0),
    },
    a.player,
    { ...me, hand: addHands(me.hand, a.cards, -1) },
  );
  if (next.discardsOwed.every((n) => n === 0)) next = changePhase(next, 'move_robber', events);
  return { state: next, events };
}

function moveRobber(state: GameState, a: Extract<Action, { type: 'move_robber' }>): StepResult {
  if (state.phase !== 'move_robber') return fail('WRONG_PHASE', 'cannot move the robber now');
  if (a.player !== state.current) return fail('NOT_YOUR_TURN', 'not your turn');
  if (a.hex === state.robber) return fail('BAD_ROBBER_MOVE', 'robber must move to a different hex');
  const events: GameEvent[] = [{ type: 'robber_moved', player: a.player, hex: a.hex }];
  let next: GameState = { ...state, robber: a.hex };
  next = changePhase(
    next,
    stealVictims(next, a.hex, a.player).length > 0 ? 'steal' : 'main',
    events,
  );
  return { state: next, events };
}

function steal(state: GameState, a: Extract<Action, { type: 'steal' }>): StepResult {
  if (state.phase !== 'steal') return fail('WRONG_PHASE', 'cannot steal now');
  if (a.player !== state.current) return fail('NOT_YOUR_TURN', 'not your turn');
  if (!stealVictims(state, state.robber, a.player).includes(a.victim))
    return fail('BAD_VICTIM', 'that player cannot be stolen from');
  const victim = state.players[a.victim] as PlayerState;
  const thief = state.players[a.player] as PlayerState;
  const [pick, rng] = nextInt(state.rng, handTotal(victim.hand));
  let left = pick;
  let taken: Resource = 'wood';
  for (const r of RESOURCES) {
    if (left < victim.hand[r]) {
      taken = r;
      break;
    }
    left -= victim.hand[r];
  }
  const events: GameEvent[] = [
    { type: 'card_stolen', thief: a.player, victim: a.victim, resource: taken },
  ];
  let next = withPlayer({ ...state, rng }, a.victim, {
    ...victim,
    hand: { ...victim.hand, [taken]: victim.hand[taken] - 1 },
  });
  next = withPlayer(next, a.player, {
    ...thief,
    hand: { ...thief.hand, [taken]: thief.hand[taken] + 1 },
  });
  next = changePhase(next, 'main', events);
  return { state: next, events };
}

function endTurn(state: GameState, a: Extract<Action, { type: 'end_turn' }>): StepResult {
  if (state.phase !== 'main') return fail('WRONG_PHASE', 'cannot end turn now');
  if (a.player !== state.current) return fail('NOT_YOUR_TURN', 'not your turn');
  const events: GameEvent[] = [];
  const current = ((state.current + 1) % PLAYER_COUNT) as PlayerId;
  let next: GameState = { ...state, current, turnNumber: state.turnNumber + 1, lastRoll: null };
  next = changePhase(next, 'roll', events);
  events.push({ type: 'turn_started', player: current });
  return { state: next, events };
}

// ---------- entry point ----------

function dispatch(state: GameState, a: Action): StepResult {
  switch (a.type) {
    case 'place_setup_settlement':
      return placeSetupSettlement(state, a);
    case 'place_setup_road':
      return placeSetupRoad(state, a);
    case 'roll_dice':
      return rollDice(state, a);
    case 'discard':
      return discard(state, a);
    case 'move_robber':
      return moveRobber(state, a);
    case 'steal':
      return steal(state, a);
    case 'end_turn':
      return endTurn(state, a);
  }
}

/** Victory is checked only for the active player, after each of their actions. */
function checkVictory(step: Step, actor: PlayerId): Step {
  const { state } = step;
  if (state.phase === 'game_over' || state.phase.startsWith('setup')) return step;
  if (state.current !== actor || victoryPoints(state, actor) < VICTORY_POINTS_TO_WIN) return step;
  const events = [...step.events];
  const next = changePhase({ ...state, winner: actor }, 'game_over', events);
  events.push({ type: 'game_won', player: actor });
  return { state: next, events };
}

/** The single mutation path. Never mutates `state`; accepts untrusted input. */
export function applyAction(state: GameState, action: Action | unknown): ApplyResult {
  const parsed = parseAction(action);
  if (!parsed.ok) return parsed;
  if (state.phase === 'game_over') {
    return { ok: false, error: { code: 'GAME_OVER', message: 'the game has ended' } };
  }
  const res = dispatch(state, parsed.action);
  if ('error' in res) return { ok: false, error: res.error };
  const done = checkVictory(res, parsed.action.player);
  return { ok: true, state: done.state, events: done.events };
}
