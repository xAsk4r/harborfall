import { updateLongestRoad } from '../awards';
import { changePhase, fail, stealVictims, type StepResult } from '../core';
import { setAt } from '../state';
import {
  RESOURCES,
  type Action,
  type GameEvent,
  type GameState,
  type Hand,
  type PlayerId,
} from '../types';
import { topologyFor } from '../topology';
import { afterSeven, continueAfterChoice } from './dice';
import { pillageAction } from './raiders';
import { BOON_HAND_LIMIT } from './progressCards';
import { addToHand, anyDeck, boonsOf, drawBoon, mustShed, removeFromHand, toBottom } from './deck';
import {
  COMMODITIES,
  KNIGHTS_PER_LEVEL,
  type BoonTask,
  type Card,
  type Choice,
  type CommodityHand,
  type Knight,
} from './types';
import {
  X,
  bankCount,
  commodityTotal,
  knightAt,
  knightsOf,
  moveCard,
  stealOne,
  vertexEmpty,
  withExp,
} from './util';

type Of<T extends Action['type']> = Extract<Action, { type: T }>;

/** Who must act while an `exp_choice` is pending. */
export function choiceActor(s: GameState): PlayerId | null {
  const c = X(s).choice;
  if (c === null) return null;
  switch (c.kind) {
    case 'relocate':
    case 'surrender':
    case 'capital':
      return c.owner;
    case 'take':
    case 'spy':
      return c.by;
    case 'boon':
    case 'give':
      return c.queue[0]?.player ?? null;
    default:
      return c.queue[0] ?? null;
  }
}

/** Sets what is still pending, or carries on with the roll / main phase when nothing is. */
function settle(s: GameState, choice: Choice | null, events: GameEvent[]): GameState {
  const next = withExp(s, { choice });
  return choice === null ? continueAfterChoice(next, events) : next;
}

/** Drops draw tasks once every deck is empty. */
function boonQueue(s: GameState, queue: readonly BoonTask[]): Choice | null {
  const live = queue.filter((t) => t.task === 'discard' || anyDeck(s));
  return live.length > 0 ? { kind: 'boon', queue: live } : null;
}

export function drawBoonChoice(s: GameState, a: Of<'draw_boon'>): StepResult {
  const c = X(s).choice;
  const t = c?.kind === 'boon' ? c.queue[0] : undefined;
  if (s.phase !== 'exp_choice' || c?.kind !== 'boon' || t?.task !== 'draw')
    return fail('WRONG_PHASE', 'no progress card to draw');
  if (t.player !== a.player) return fail('NOT_YOUR_TURN', 'not your choice');
  if (X(s).decks[a.track].length === 0) return fail('BANK_EMPTY', 'that deck is empty');
  const events: GameEvent[] = [];
  const next = drawBoon(s, a.player, a.track, events);
  const rest = c.queue.slice(1);
  const queue = mustShed(next, a.player)
    ? [{ player: a.player, task: 'discard' as const }, ...rest]
    : rest;
  return { state: settle(next, boonQueue(next, queue), events), events };
}

/** A progress card goes under its deck: off-turn over the limit, or the active player before end_turn. */
export function discardBoon(s: GameState, a: Of<'discard_boon'>): StepResult {
  const c = X(s).choice;
  const t = c?.kind === 'boon' ? c.queue[0] : undefined;
  const prompted = s.phase === 'exp_choice' && t?.task === 'discard' && t.player === a.player;
  const ownTurn =
    s.phase === 'main' && a.player === s.current && boonsOf(s, a.player).length > BOON_HAND_LIMIT;
  if (!prompted && !ownTurn) return fail('WRONG_PHASE', 'no progress card to discard');
  if (!boonsOf(s, a.player).includes(a.card))
    return fail('BAD_CHOICE', 'you do not hold that card');
  const events: GameEvent[] = [{ type: 'boon_discarded', player: a.player, card: a.card }];
  const next = toBottom(removeFromHand(s, a.player, a.card), a.card);
  if (!prompted || c?.kind !== 'boon') return { state: next, events };
  const rest = c.queue.slice(1);
  const queue = mustShed(next, a.player) ? [t as BoonTask, ...rest] : rest;
  return { state: settle(next, boonQueue(next, queue), events), events };
}

const handOfCards = (s: GameState, p: PlayerId): { hand: Hand; comm: CommodityHand } => ({
  hand: (s.players[p] as GameState['players'][number]).hand,
  comm: X(s).commodities[p] as CommodityHand,
});

/** Checks a selection of exactly `count` cards that `owner` holds. */
function selection(
  s: GameState,
  owner: PlayerId,
  a: { cards: Hand; commodities: CommodityHand },
  count: number,
  commodityOnly: boolean,
): StepResult | null {
  const { hand, comm } = handOfCards(s, owner);
  const n = RESOURCES.reduce((k, r) => k + a.cards[r], 0) + commodityTotal(a.commodities);
  if (n !== count) return fail('BAD_CHOICE', `choose exactly ${count} cards`);
  if (commodityOnly && RESOURCES.some((r) => a.cards[r] > 0))
    return fail('BAD_CHOICE', 'only commodities may be given');
  if (
    RESOURCES.some((r) => a.cards[r] > hand[r]) ||
    COMMODITIES.some((k) => a.commodities[k] > comm[k])
  )
    return fail('BAD_CHOICE', 'not enough cards');
  return null;
}

function moveSelection(
  s: GameState,
  from: PlayerId,
  to: PlayerId | null,
  a: { cards: Hand; commodities: CommodityHand },
): GameState {
  let next = s;
  const kinds: [Card, number][] = [
    ...RESOURCES.map((r): [Card, number] => [r, a.cards[r]]),
    ...COMMODITIES.map((k): [Card, number] => [k, a.commodities[k]]),
  ];
  for (const [card, n] of kinds) {
    if (n === 0) continue;
    next = moveCard(next, from, card, -n);
    if (to !== null) next = moveCard(next, to, card, n);
  }
  return next;
}

export function giveCards(s: GameState, a: Of<'give_cards'>): StepResult {
  const c = X(s).choice;
  const t = c?.kind === 'give' ? c.queue[0] : undefined;
  if (s.phase !== 'exp_choice' || c?.kind !== 'give' || t === undefined)
    return fail('WRONG_PHASE', 'nothing to give');
  if (t.player !== a.player) return fail('NOT_YOUR_TURN', 'not your choice');
  const bad = selection(s, a.player, a, t.count, t.commodityOnly);
  if (bad) return bad;
  const events: GameEvent[] = [{ type: 'cards_given', player: a.player, to: c.to, count: t.count }];
  const next = moveSelection(s, a.player, c.to, a);
  const rest = c.queue.slice(1);
  return { state: settle(next, rest.length > 0 ? { ...c, queue: rest } : null, events), events };
}

export function takeCards(s: GameState, a: Of<'take_cards'>): StepResult {
  const c = X(s).choice;
  if (s.phase !== 'exp_choice' || c?.kind !== 'take') return fail('WRONG_PHASE', 'nothing to take');
  if (c.by !== a.player) return fail('NOT_YOUR_TURN', 'not your choice');
  const bad = selection(s, c.from, a, c.count, false);
  if (bad) return bad;
  const events: GameEvent[] = [{ type: 'cards_given', player: c.from, to: c.by, count: c.count }];
  return { state: settle(moveSelection(s, c.from, c.by, a), null, events), events };
}

export function takeBoon(s: GameState, a: Of<'take_boon'>): StepResult {
  const c = X(s).choice;
  if (s.phase !== 'exp_choice' || c?.kind !== 'spy') return fail('WRONG_PHASE', 'nothing to take');
  if (c.by !== a.player) return fail('NOT_YOUR_TURN', 'not your choice');
  if (!boonsOf(s, c.from).includes(a.card)) return fail('BAD_CHOICE', 'they do not hold that card');
  const events: GameEvent[] = [{ type: 'boon_taken', thief: c.by, victim: c.from, card: a.card }];
  const next = addToHand(removeFromHand(s, c.from, a.card), c.by, a.card);
  return { state: settle(next, null, events), events };
}

/** Turncoat: the victim gives up a knight; the card's player may place one like it. */
export function surrenderKnight(s: GameState, a: Of<'surrender_knight'>): StepResult {
  const c = X(s).choice;
  if (s.phase !== 'exp_choice' || c?.kind !== 'surrender')
    return fail('WRONG_PHASE', 'no knight to give up');
  if (c.owner !== a.player) return fail('NOT_YOUR_TURN', 'not your choice');
  const k = knightAt(s, a.vertex);
  if (k === null || k.owner !== a.player) return fail('BAD_CHOICE', 'choose one of your knights');
  const events: GameEvent[] = [
    { type: 'knight_relocated', player: a.player, from: a.vertex, to: null },
  ];
  let next = withExp(s, { knights: X(s).knights.filter((x) => x.vertex !== a.vertex) });
  next = updateLongestRoad(next, events);
  // same level if a piece is free, else a basic knight, else nothing
  const free = (lv: number) =>
    knightsOf(next, c.by).filter((x) => x.level === lv).length < KNIGHTS_PER_LEVEL;
  const level = free(k.level) ? k.level : free(1) ? 1 : null;
  const options = [...Array(s.vertices.length).keys()].filter(
    (v) =>
      vertexEmpty(next, v) &&
      (topologyFor(s.board).vertexEdges[v] as readonly number[]).some(
        (e) => next.edges[e] === c.by,
      ),
  );
  if (level === null || options.length === 0) return { state: settle(next, null, events), events };
  const knight: Knight = {
    vertex: a.vertex,
    owner: c.by,
    level,
    active: k.active,
    locked: false,
    promoted: false,
  };
  return {
    state: withExp(next, {
      choice: { kind: 'relocate', owner: c.by, from: a.vertex, knight, options },
    }),
    events,
  };
}

export function discardExpansion(s: GameState, a: Of<'discard'>): StepResult {
  if (s.phase !== 'discard') return fail('WRONG_PHASE', 'no discard pending');
  const owes = s.discardsOwed[a.player] ?? 0;
  if (owes <= 0) return fail('BAD_DISCARD', 'you owe no discard');
  const me = s.players[a.player] as GameState['players'][number];
  const comm = a.commodities ?? { fabric: 0, ingot: 0, scroll: 0 };
  const count = RESOURCES.reduce((n, r) => n + a.cards[r], 0) + commodityTotal(comm);
  if (count !== owes) return fail('BAD_DISCARD', `must discard exactly ${owes}`);
  if (RESOURCES.some((r) => a.cards[r] > me.hand[r]))
    return fail('BAD_DISCARD', 'not enough cards');
  const mine = X(s).commodities[a.player];
  if (mine === undefined || COMMODITIES.some((c) => comm[c] > mine[c]))
    return fail('BAD_DISCARD', 'not enough commodities');

  let next = s;
  for (const r of RESOURCES) if (a.cards[r] > 0) next = moveCard(next, a.player, r, -a.cards[r]);
  for (const c of COMMODITIES) if (comm[c] > 0) next = moveCard(next, a.player, c, -comm[c]);
  next = { ...next, discardsOwed: setAt(next.discardsOwed, a.player, 0) };
  const events: GameEvent[] = [{ type: 'player_discarded', player: a.player, count: owes }];
  if (next.discardsOwed.every((n) => n === 0)) next = afterSeven(next, events);
  return { state: next, events };
}

export function stealExpansion(s: GameState, a: Of<'steal'>): StepResult {
  if (s.phase !== 'steal') return fail('WRONG_PHASE', 'cannot steal now');
  if (a.player !== s.current) return fail('NOT_YOUR_TURN', 'not your turn');
  if (!stealVictims(s, s.robber, a.player).includes(a.victim))
    return fail('BAD_VICTIM', 'that player cannot be stolen from');
  const events: GameEvent[] = [];
  const next = stealOne(s, a.player, a.victim, events);
  return { state: changePhase(next, next.robberReturn, events), events };
}

export function academyPick(s: GameState, a: Of<'academy_pick'>): StepResult {
  const c = X(s).choice;
  if (s.phase !== 'exp_choice' || c === null || c.kind !== 'academy')
    return fail('WRONG_PHASE', 'no resource to take');
  if (c.queue[0] !== a.player) return fail('NOT_YOUR_TURN', 'not your choice');
  if (bankCount(s, a.resource) < 1) return fail('BANK_EMPTY', 'bank has none of that resource');
  const events: GameEvent[] = [
    { type: 'academy_resource', player: a.player, resource: a.resource },
  ];
  let next = moveCard(s, a.player, a.resource, 1);
  // a pick can empty the bank: the rest of the queue would have nothing to take
  const rest = RESOURCES.some((r) => next.bank[r] > 0) ? c.queue.slice(1) : [];
  next = withExp(next, { choice: rest.length > 0 ? { kind: 'academy', queue: rest } : null });
  if (rest.length === 0) next = continueAfterChoice(next, events);
  return { state: next, events };
}

export function relocateKnight(s: GameState, a: Of<'relocate_knight'>): StepResult {
  const c = X(s).choice;
  if (s.phase !== 'exp_choice' || c === null || c.kind !== 'relocate')
    return fail('WRONG_PHASE', 'no knight to relocate');
  if (c.owner !== a.player) return fail('NOT_YOUR_TURN', 'not your choice');
  if (!c.options.includes(a.vertex)) return fail('BAD_CHOICE', 'cannot place the knight there');
  const events: GameEvent[] = [
    { type: 'knight_relocated', player: a.player, from: c.from, to: a.vertex },
  ];
  let next = withExp(s, {
    knights: [...X(s).knights, { ...c.knight, vertex: a.vertex }],
    choice: null,
  });
  next = updateLongestRoad(next, events); // the knight may cut an enemy road
  next = continueAfterChoice(next, events);
  return { state: next, events };
}

export function pillageChoice(s: GameState, a: Of<'pillage_city'>): StepResult {
  return pillageAction(s, a, continueAfterChoice);
}
