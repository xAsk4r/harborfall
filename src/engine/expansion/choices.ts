import { updateLongestRoad } from '../awards';
import { changePhase, fail, stealVictims, type StepResult } from '../core';
import { nextInt } from '../rng';
import { setAt } from '../state';
import {
  RESOURCES,
  type Action,
  type GameEvent,
  type GameState,
  type PlayerId,
  type Resource,
} from '../types';
import { afterSeven, continueAfterChoice } from './dice';
import { pillageAction } from './raiders';
import { COMMODITIES, type Card, type Commodity } from './types';
import { X, bankCount, cardCount, commodityTotal, moveCard, withExp } from './util';

type Of<T extends Action['type']> = Extract<Action, { type: T }>;

/** Who must act while an `exp_choice` is pending. */
export function choiceActor(s: GameState): PlayerId | null {
  const c = X(s).choice;
  if (c === null) return null;
  return c.kind === 'relocate' ? c.owner : (c.queue[0] ?? null);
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
  const total = cardCount(s, a.victim);
  const [pick, rng] = nextInt(s.rng, total);
  const victimHand = (s.players[a.victim] as GameState['players'][number]).hand;
  const victimComm = X(s).commodities[a.victim] as Record<Commodity, number>;
  const pool: Card[] = [];
  for (const r of RESOURCES) pool.push(...Array<Card>(victimHand[r]).fill(r));
  for (const c of COMMODITIES) pool.push(...Array<Card>(victimComm[c]).fill(c));
  const taken = pool[pick] as Card;
  let next = moveCard({ ...s, rng }, a.victim, taken, -1);
  // the card goes from the victim to the thief, not through the bank
  next = moveCard(next, a.player, taken, 1);
  const events: GameEvent[] = [
    COMMODITIES.includes(taken as Commodity)
      ? {
          type: 'commodity_stolen',
          thief: a.player,
          victim: a.victim,
          commodity: taken as Commodity,
        }
      : {
          type: 'card_stolen',
          thief: a.player,
          victim: a.victim,
          resource: taken as Resource,
        },
  ];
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
  const rest = c.queue.slice(1);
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
