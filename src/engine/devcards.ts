import { anyFreeSpot } from './build';
import { shipsLeft } from './sea/rules';
import { updateLargestArmy } from './awards';
import {
  COST,
  addHands,
  canPay,
  changePhase,
  fail,
  payBank,
  player,
  withPlayer,
  type StepResult,
} from './core';
import {
  RESOURCES,
  type Action,
  type DevCard,
  type GameEvent,
  type GameState,
  type PlayerId,
  type Resource,
} from './types';

type Of<T extends Action['type']> = Extract<Action, { type: T }>;

export function buyDevCard(state: GameState, a: Of<'buy_dev_card'>): StepResult {
  if (state.phase !== 'main') return fail('WRONG_PHASE', 'cannot buy now');
  if (a.player !== state.current) return fail('NOT_YOUR_TURN', 'not your turn');
  if (state.devDeck.length === 0) return fail('BANK_EMPTY', 'the development deck is empty');
  if (!canPay(player(state, a.player).hand, COST.dev))
    return fail('CANNOT_AFFORD', 'need ore + wool + grain');
  const card = state.devDeck[state.devDeck.length - 1] as DevCard;
  let next = payBank({ ...state, devDeck: state.devDeck.slice(0, -1) }, a.player, COST.dev);
  const me = player(next, a.player);
  next = withPlayer(next, a.player, { ...me, newDevCards: [...me.newDevCards, card] });
  return { state: next, events: [{ type: 'dev_card_bought', player: a.player, card }] };
}

/** Shared gate for playing a card; `phases` lists where it may be played. */
function gate(
  state: GameState,
  p: PlayerId,
  card: DevCard,
  phases: readonly string[],
): StepResult | null {
  if (!phases.includes(state.phase)) return fail('WRONG_PHASE', 'cannot play that card now');
  if (p !== state.current) return fail('NOT_YOUR_TURN', 'not your turn');
  if (state.devPlayed) return fail('DEV_CARD_RULE', 'one development card per turn');
  if (state.table === undefined && !player(state, p).devCards.includes(card))
    return fail('DEV_CARD_RULE', 'you have no playable card of that kind');
  return null;
}

/** Marks the card used (removes one copy) and the turn's single play. */
function use(state: GameState, p: PlayerId, card: DevCard, events: GameEvent[]): GameState {
  const me = player(state, p);
  const i = me.devCards.indexOf(card);
  const devCards = me.devCards.filter((_, k) => k !== i);
  events.push({ type: 'dev_card_played', player: p, card });
  return withPlayer({ ...state, devPlayed: true }, p, { ...me, devCards });
}

export function playKnight(state: GameState, a: Of<'play_knight'>): StepResult {
  const bad = gate(state, a.player, 'knight', ['roll', 'main']);
  if (bad) return bad;
  const events: GameEvent[] = [];
  let next = use(state, a.player, 'knight', events);
  const me = player(next, a.player);
  next = withPlayer(next, a.player, { ...me, knightsPlayed: me.knightsPlayed + 1 });
  next = updateLargestArmy(next, a.player, events);
  next = changePhase(
    { ...next, robberReturn: state.phase === 'roll' ? 'roll' : 'main' },
    'move_robber',
    events,
  );
  return { state: next, events };
}

export function playRoadBuilding(state: GameState, a: Of<'play_road_building'>): StepResult {
  const bad = gate(state, a.player, 'road_building', ['main']);
  if (bad) return bad;
  const ships = state.sea === undefined ? 0 : shipsLeft(state, a.player);
  const left = player(state, a.player).piecesLeft.road + ships;
  if (left <= 0 || !anyFreeSpot(state, a.player))
    return fail('DEV_CARD_RULE', 'no road can be placed');
  const events: GameEvent[] = [];
  const next = changePhase(
    { ...use(state, a.player, 'road_building', events), freeRoads: Math.min(2, left) },
    'road_building',
    events,
  );
  return { state: next, events };
}

export function playYearOfPlenty(state: GameState, a: Of<'play_year_of_plenty'>): StepResult {
  const bad = gate(state, a.player, 'year_of_plenty', ['main']);
  if (bad) return bad;
  const [x, y] = a.resources;
  const asked = { wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 };
  asked[x] += 1;
  asked[y] += 1;
  if (RESOURCES.some((r) => asked[r] > state.bank[r]))
    return fail('BANK_EMPTY', 'the bank cannot pay that');
  const events: GameEvent[] = [];
  let next = use(state, a.player, 'year_of_plenty', events);
  const me = player(next, a.player);
  next = withPlayer({ ...next, bank: addHands(next.bank, asked, -1) }, a.player, {
    ...me,
    hand: addHands(me.hand, asked, 1),
  });
  events.push({ type: 'resources_gained', player: a.player, resources: asked });
  return { state: next, events };
}

export function playMonopoly(state: GameState, a: Of<'play_monopoly'>): StepResult {
  const bad = gate(state, a.player, 'monopoly', ['main']);
  if (bad) return bad;
  const events: GameEvent[] = [];
  let next = use(state, a.player, 'monopoly', events);
  const r: Resource = a.resource;
  let taken = 0;
  next = {
    ...next,
    players: next.players.map((p, i) => {
      if (i === a.player) return p;
      taken += p.hand[r];
      return { ...p, hand: { ...p.hand, [r]: 0 } };
    }),
  };
  const me = player(next, a.player);
  next = withPlayer(next, a.player, { ...me, hand: { ...me.hand, [r]: me.hand[r] + taken } });
  events.push({ type: 'monopoly_taken', player: a.player, resource: r, amount: taken });
  return { state: next, events };
}
