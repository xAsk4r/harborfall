import { bankRatio, canPay, fail, payBank, type StepResult } from '../core';
import type { Action, GameEvent, GameState, PlayerId } from '../types';
import { MAX_IMPROVEMENT, MAX_RAMPARTS, RAMPART_COST, TRACK_COMMODITY, type Card } from './types';
import { X, bankCount, countCard, isCommodity, moveCard, rampartsOf, withExp } from './util';

type Of<T extends Action['type']> = Extract<Action, { type: T }>;

function guard(s: GameState, p: PlayerId): StepResult | null {
  if (s.phase !== 'main') return fail('WRONG_PHASE', 'cannot do that now');
  if (p !== s.current) return fail('NOT_YOUR_TURN', 'not your turn');
  return null;
}

export const cityCount = (s: GameState, p: PlayerId): number =>
  s.vertices.filter((b) => b !== null && b.owner === p && b.kind === 'city').length;

/** Cards needed for the player's next level on a track (level n costs n). */
export const improveCost = (s: GameState, p: PlayerId, track: Of<'improve'>['track']): number =>
  (X(s).improvements[p]?.[track] ?? 0) + 1;

export function improve(s: GameState, a: Of<'improve'>): StepResult {
  const bad = guard(s, a.player);
  if (bad) return bad;
  if (cityCount(s, a.player) < 1) return fail('EXPANSION_RULE', 'you need a city to improve');
  const level = X(s).improvements[a.player]?.[a.track] ?? 0;
  if (level >= MAX_IMPROVEMENT) return fail('EXPANSION_RULE', 'highest level for now');
  const cost = level + 1;
  const commodity = TRACK_COMMODITY[a.track];
  if (countCard(s, a.player, commodity) < cost)
    return fail('CANNOT_AFFORD', `need ${cost} ${commodity}`);
  let next = moveCard(s, a.player, commodity, -cost);
  next = withExp(next, {
    improvements: X(next).improvements.map((r, i) =>
      i === a.player ? { ...r, [a.track]: level + 1 } : r,
    ),
  });
  const events: GameEvent[] = [
    { type: 'improved', player: a.player, track: a.track, level: level + 1 },
  ];
  return { state: next, events };
}

export function buildRampart(s: GameState, a: Of<'build_rampart'>): StepResult {
  const bad = guard(s, a.player);
  if (bad) return bad;
  const b = s.vertices[a.vertex];
  if (b === null || b === undefined || b.owner !== a.player || b.kind !== 'city')
    return fail('EXPANSION_RULE', 'a rampart goes under one of your cities');
  if (X(s).ramparts.includes(a.vertex)) return fail('OCCUPIED', 'this city has a rampart');
  if (rampartsOf(s, a.player) >= MAX_RAMPARTS) return fail('NO_PIECES', 'no ramparts left');
  const me = s.players[a.player] as GameState['players'][number];
  if (!canPay(me.hand, RAMPART_COST)) return fail('CANNOT_AFFORD', 'need 2 brick');
  const next = withExp(payBank(s, a.player, RAMPART_COST), {
    ramparts: [...X(s).ramparts, a.vertex],
  });
  return {
    state: next,
    events: [{ type: 'rampart_built', player: a.player, vertex: a.vertex }],
  };
}

/** Bank ratio for giving one kind of card: harbors for resources, commerce level 3 for commodities. */
export function exchangeRatio(s: GameState, p: PlayerId, give: Card): number {
  if (!isCommodity(give)) return bankRatio(s, p, give);
  return (X(s).improvements[p]?.commerce ?? 0) >= 3 ? 2 : 4;
}

export function exchange(s: GameState, a: Of<'exchange'>): StepResult {
  const bad = guard(s, a.player);
  if (bad) return bad;
  if (a.give === a.receive) return fail('BAD_TRADE', 'choose two different cards');
  if (!isCommodity(a.give) && !isCommodity(a.receive))
    return fail('EXPANSION_RULE', 'use bank_trade for two resources');
  const ratio = exchangeRatio(s, a.player, a.give);
  if (countCard(s, a.player, a.give) < ratio)
    return fail('CANNOT_AFFORD', `need ${ratio} ${a.give}`);
  if (bankCount(s, a.receive) < 1) return fail('BANK_EMPTY', 'the bank has none of that');
  let next = moveCard(s, a.player, a.give, -ratio);
  next = moveCard(next, a.player, a.receive, 1);
  return {
    state: next,
    events: [{ type: 'exchanged', player: a.player, give: a.give, receive: a.receive, ratio }],
  };
}
