import { parseAction } from './actions';
import { afterEndTurn, dispatchExpansion, rejectInBase } from './expansion';
import { buildCity, buildRoad, buildSettlement } from './build';
import {
  addHands,
  advanceSetup,
  changePhase,
  fail,
  player,
  afterThief,
  stealTargets,
  vertexFreeForSettlement,
  withPlayer,
  type Step,
  type StepResult,
} from './core';
import {
  buyDevCard,
  playKnight,
  playMonopoly,
  playRoadBuilding,
  playYearOfPlenty,
} from './devcards';
import { nextInt, rollDie } from './rng';
import { TERRAIN_RESOURCE, handTotal, setAt, victoryPoints, victoryTarget } from './state';
import {
  acceptTrade,
  bankTrade,
  cancelTrade,
  confirmTrade,
  counterTrade,
  proposeTrade,
  rejectTrade,
} from './trade';
import { canDeclare, clearBought, dispatchTable } from './table/actions';
import { blockedLand, costOf } from './table/pay';
import { HAND_LIMIT } from './expansion/types';
import { topologyFor } from './topology';
import { dispatchSea } from './sea';
import { goldDue, goldGate, goldOwed, markHome, reveal, seaEndTurn } from './sea/hooks';
import { S, edgeTouchesLand, isHidden, isSeaHex, isStartVertex, withSea } from './sea/rules';
import {
  RESOURCES,
  type Action,
  type ApplyResult,
  type GameEvent,
  type GameState,
  type Hand,
  type PlayerId,
  type PlayerState,
  type Resource,
} from './types';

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
  if (state.sea !== undefined && !isStartVertex(state, a.vertex))
    return fail('NOT_CONNECTED', 'not a starting corner on this map');
  const me = state.players[a.player] as PlayerState;
  // expansion mode: the second setup piece is a city (SPEC 11.1 rule 1)
  const city = state.mode === 'expansion' && state.phase === 'setup_backward';
  if (city ? me.piecesLeft.city <= 0 : me.piecesLeft.settlement <= 0)
    return fail('NO_PIECES', city ? 'no cities left' : 'no settlements left');

  const events: GameEvent[] = [
    { type: 'setup_settlement_placed', player: a.player, vertex: a.vertex },
  ];
  let hand = me.hand;
  let bank = state.bank;
  if (state.phase === 'setup_backward') {
    const gained: Hand = { wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 };
    for (const h of topologyFor(state.board).vertexHexes[a.vertex] as readonly number[]) {
      const res = TERRAIN_RESOURCE[state.board.hexes[h]?.terrain ?? 'desert'];
      if (res !== null && bank[res] - gained[res] > 0) gained[res] += 1;
    }
    if (state.table === undefined) {
      hand = addHands(hand, gained, 1);
      bank = addHands(bank, gained, -1);
    }
    events.push({ type: 'setup_resources_granted', player: a.player, resources: gained });
  }
  const next = withPlayer(
    {
      ...state,
      bank,
      vertices: setAt(state.vertices, a.vertex, {
        owner: a.player,
        kind: city ? ('city' as const) : ('settlement' as const),
      }),
      setup: { ...state.setup, pendingRoadFrom: a.vertex },
    },
    a.player,
    {
      ...me,
      hand,
      piecesLeft: city
        ? { ...me.piecesLeft, city: me.piecesLeft.city - 1 }
        : { ...me.piecesLeft, settlement: me.piecesLeft.settlement - 1 },
    },
  );
  return {
    state: next.sea === undefined ? next : markHome(next, a.player, a.vertex),
    events,
  };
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
  if (!(topologyFor(state.board).vertexEdges[from] as readonly number[]).includes(a.edge))
    return fail('NOT_CONNECTED', 'road must touch the settlement just placed');
  if (
    state.sea !== undefined &&
    (state.sea.ships[a.edge] !== null || !edgeTouchesLand(state, a.edge))
  )
    return fail('OCCUPIED', 'no road can go there');
  const me = state.players[a.player] as PlayerState;
  if (me.piecesLeft.road <= 0) return fail('NO_PIECES', 'no roads left');

  const events: GameEvent[] = [{ type: 'setup_road_placed', player: a.player, edge: a.edge }];
  const next = withPlayer({ ...state, edges: setAt(state.edges, a.edge, a.player) }, a.player, {
    ...me,
    piecesLeft: { ...me.piecesLeft, road: me.piecesLeft.road - 1 },
  });
  return { state: advanceSetup(next, events), events };
}

// ---------- dice & production ----------

function produce(state: GameState, total: number, events: GameEvent[]): GameState {
  // owed[player][resource]
  const owed: Hand[] = state.players.map(() => ({ wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 }));
  state.board.hexes.forEach((hex, h) => {
    if (hex.token !== total || h === state.robber) return;
    const res = TERRAIN_RESOURCE[hex.terrain];
    if (res === null) return;
    for (const v of topologyFor(state.board).hexVertices[h] as readonly number[]) {
      const b = state.vertices[v];
      if (b === null || b === undefined) continue;
      (owed[b.owner] as Hand)[res] += b.kind === 'city' ? 2 : 1;
    }
  });

  let bank = state.bank;
  let players = state.players;
  const pay = (res: Resource, id: PlayerId, amount: number): void => {
    events.push({ type: 'resources_produced', player: id, resource: res, amount });
    if (state.table !== undefined) return; // told, and handed out by the table
    const p = players[id] as PlayerState;
    players = setAt(players, id, { ...p, hand: { ...p.hand, [res]: p.hand[res] + amount } });
    bank = { ...bank, [res]: bank[res] - amount };
  };

  for (const res of RESOURCES) {
    const owedBy = owed.map((h) => h[res]);
    const sum = owedBy.reduce((a, b) => a + b, 0);
    if (sum === 0) continue;
    if (state.table !== undefined || bank[res] >= sum) {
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
  const next = { ...state, bank, players };
  if (next.table !== undefined) {
    events.push(...goldDue(next, total), ...blockedLand(next, total));
    return next;
  }
  if (next.sea === undefined) return next;
  return withSea(next, { gold: [...S(next).gold, ...goldOwed(next, total)] });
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
  if (state.table !== undefined) {
    events.push({ type: 'discard_limits', limits: state.players.map(() => HAND_LIMIT) });
    next = changePhase({ ...next, robberReturn: 'main' }, 'move_robber', events);
    return { state: next, events };
  }
  const owes = state.players.map((p) => {
    const n = handTotal(p.hand);
    return n > HAND_LIMIT ? Math.floor(n / 2) : 0;
  });
  next = { ...next, discardsOwed: owes, robberReturn: 'main' };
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
  if (state.sea !== undefined && (isSeaHex(state, a.hex) || isHidden(state, a.hex)))
    return fail('BAD_ROBBER_MOVE', 'the robber stays on known land');
  const events: GameEvent[] = [{ type: 'robber_moved', player: a.player, hex: a.hex }];
  let next: GameState = { ...state, robber: a.hex };
  if (next.sea !== undefined) next = withSea(next, { robbed: 'robber' });
  return { state: afterThief(next, a.player, next.robberReturn, events), events };
}

function steal(state: GameState, a: Extract<Action, { type: 'steal' }>): StepResult {
  if (state.phase !== 'steal') return fail('WRONG_PHASE', 'cannot steal now');
  if (a.player !== state.current) return fail('NOT_YOUR_TURN', 'not your turn');
  if (!stealTargets(state, a.player).includes(a.victim))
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
  next = changePhase(next, next.robberReturn, events);
  return { state: next, events };
}

function endTurn(state: GameState, a: Extract<Action, { type: 'end_turn' }>): StepResult {
  if (state.phase !== 'main') return fail('WRONG_PHASE', 'cannot end turn now');
  if (a.player !== state.current) return fail('NOT_YOUR_TURN', 'not your turn');
  const events: GameEvent[] = [];
  const current = ((state.current + 1) % state.players.length) as PlayerId;
  const ender = player(state, a.player);
  let next: GameState = {
    ...state,
    current,
    turnNumber: state.turnNumber + 1,
    lastRoll: null,
    devPlayed: false,
    trade: null,
  };
  next = withPlayer(next, a.player, {
    ...ender,
    devCards: [...ender.devCards, ...ender.newDevCards],
    newDevCards: [],
  });
  if (next.mode === 'expansion') next = afterEndTurn(next);
  if (next.sea !== undefined) next = seaEndTurn(next);
  next = changePhase(next, 'roll', events);
  events.push({ type: 'turn_started', player: current });
  return { state: next, events };
}

// ---------- entry point ----------

function dispatch(state: GameState, a: Action): StepResult {
  const table = dispatchTable(state, a);
  if (table !== undefined) return table;
  const sea = dispatchSea(state, a);
  if (sea !== undefined) return sea;
  if (state.mode === 'expansion') {
    const x = dispatchExpansion(state, a);
    if (x !== undefined) return x;
  } else {
    const r = rejectInBase(a);
    if (r !== undefined) return r;
  }
  return dispatchBase(state, a);
}

function dispatchBase(state: GameState, a: Action): StepResult {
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
    case 'build_road':
      return buildRoad(state, a);
    case 'build_settlement':
      return buildSettlement(state, a);
    case 'build_city':
      return buildCity(state, a);
    case 'bank_trade':
      return bankTrade(state, a);
    case 'buy_dev_card':
      return buyDevCard(state, a);
    case 'play_knight':
      return playKnight(state, a);
    case 'play_road_building':
      return playRoadBuilding(state, a);
    case 'play_year_of_plenty':
      return playYearOfPlenty(state, a);
    case 'play_monopoly':
      return playMonopoly(state, a);
    case 'propose_trade':
      return proposeTrade(state, a);
    case 'accept_trade':
      return acceptTrade(state, a);
    case 'reject_trade':
      return rejectTrade(state, a);
    case 'counter_trade':
      return counterTrade(state, a);
    case 'confirm_trade':
      return confirmTrade(state, a);
    case 'cancel_trade':
      return cancelTrade(state, a);
    default:
      // expansion actions are routed before this switch
      return fail('INVALID_ACTION', 'unsupported action');
  }
}

/** A table is told the price of what was done, and once that the seat on turn can win. */
function tableAfter(before: GameState, a: Action, step: Step): Step {
  const events = [...step.events];
  const cards = costOf(before, a);
  if (Object.keys(cards).length > 0) events.push({ type: 'payment_due', player: a.player, cards });
  const { current } = step.state;
  if (canDeclare(step.state) && !(before.current === current && canDeclare(before)))
    events.push({ type: 'win_ready', player: current });
  return { state: step.state, events };
}

/** Victory is checked only for the active player, after each of their actions. */
function checkVictory(step: Step, actor: PlayerId): Step {
  const { state } = step;
  if (state.phase === 'game_over' || state.phase.startsWith('setup')) return step;
  if (state.current !== actor || victoryPoints(state, actor) < victoryTarget(state)) return step;
  const events = [...step.events];
  let next = changePhase({ ...state, winner: actor }, 'game_over', events);
  // a win ends any pending expansion choice (nobody needs to answer it any more)
  if (next.exp?.choice) next = { ...next, exp: { ...next.exp, choice: null } };
  events.push({ type: 'game_won', player: actor });
  return { state: next, events };
}

/** Sea module: roads and ships may have reached hidden hexes. */
function seaReveal(step: Step, actor: PlayerId): Step {
  if (step.state.sea === undefined || step.state.sea.hidden.length === 0) return step;
  const events = [...step.events];
  return { state: reveal(step.state, actor, events), events };
}

/** Sea module: pending gold picks hold play; a finished game drops them. */
function seaAfter(step: Step): Step {
  const { state } = step;
  if (state.sea === undefined) return step;
  if (state.phase === 'game_over')
    return { ...step, state: withSea(state, { gold: [], academy: [] }) };
  const events = [...step.events];
  return { state: goldGate(state, events), events };
}

/** The single mutation path. Never mutates `state`; accepts untrusted input. */
export function applyAction(state: GameState, action: Action | unknown): ApplyResult {
  const parsed = parseAction(action, topologyFor(state.board), state.players.length);
  if (!parsed.ok) return parsed;
  if (state.phase === 'game_over') {
    return { ok: false, error: { code: 'GAME_OVER', message: 'the game has ended' } };
  }
  const a = parsed.action;
  const rolls = a.type === 'roll_dice' || (a.type === 'play_boon' && a.card === 'fate_weaver');
  const from = state.table !== undefined && state.phase === 'roll' && rolls;
  const res = dispatch(from ? clearBought(state) : state, a);
  if ('error' in res) return { ok: false, error: res.error };
  if (state.table !== undefined) return { ok: true, ...tableAfter(state, a, res) };
  const actor = a.player;
  const done = seaAfter(checkVictory(seaReveal(res, actor), actor));
  return { ok: true, state: done.state, events: done.events };
}
