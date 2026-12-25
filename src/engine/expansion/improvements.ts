import { affords, bankRatio, buyBlock, changePhase, fail, payBank, type StepResult } from '../core';
import type { Action, GameEvent, GameState, PlayerId } from '../types';
import {
  CAPITAL_LEVEL,
  MAX_IMPROVEMENT,
  MAX_RAMPARTS,
  RAMPART_COST,
  TRACK_COMMODITY,
  type Card,
  type Track,
} from './types';
import { X, bankCount, countCard, isCommodity, moveCard, rampartsOf, withExp } from './util';

type Of<T extends Action['type']> = Extract<Action, { type: T }>;

function guard(s: GameState, p: PlayerId): StepResult | null {
  if (s.phase !== 'main') return fail('WRONG_PHASE', 'cannot do that now');
  if (p !== s.current) return fail('NOT_YOUR_TURN', 'not your turn');
  return null;
}

export const cityCount = (s: GameState, p: PlayerId): number =>
  s.vertices.filter((b) => b !== null && b.owner === p && b.kind === 'city').length;

/** Cards needed for the player's next level on a track (level n costs n, less a Scaffolding). */
export const improveCost = (s: GameState, p: PlayerId, track: Track): number =>
  Math.max(0, (X(s).improvements[p]?.[track] ?? 0) + 1 - (X(s).turnFx.discount ? 1 : 0));

/** The player's cities that are not yet a capital. */
export function freeCities(s: GameState, p: PlayerId): number[] {
  const capitals = Object.values(X(s).metropolis);
  return s.vertices.flatMap((b, v) =>
    b !== null && b.owner === p && b.kind === 'city' && !capitals.includes(v) ? [v] : [],
  );
}

const capitalOwner = (s: GameState, track: Track): PlayerId | null => {
  const v = X(s).metropolis[track];
  return v === null ? null : (s.vertices[v]?.owner ?? null);
};

/** Why the player may not buy the next level now, or null when they may. */
export function improveBlock(s: GameState, p: PlayerId, track: Track): StepResult | null {
  if (cityCount(s, p) < 1) return fail('EXPANSION_RULE', 'you need a city to improve');
  const level = X(s).improvements[p]?.[track] ?? 0;
  if (level >= MAX_IMPROVEMENT) return fail('EXPANSION_RULE', 'already at the highest level');
  // levels 4 and 5 need a city that could hold this track's capital
  if (level + 1 >= CAPITAL_LEVEL && capitalOwner(s, track) !== p && freeCities(s, p).length === 0)
    return fail('EXPANSION_RULE', 'you need a city that could become a capital');
  const cost = improveCost(s, p, track);
  if (s.table === undefined && countCard(s, p, TRACK_COMMODITY[track]) < cost)
    return fail('CANNOT_AFFORD', `need ${cost} ${TRACK_COMMODITY[track]}`);
  return null;
}

/** Puts `track`'s capital on one of `p`'s cities, or asks which one when there is a choice. */
function claimCapital(s: GameState, p: PlayerId, track: Track, events: GameEvent[]): GameState {
  const options = freeCities(s, p);
  if (options.length > 1) {
    const next = withExp(s, {
      choice: { kind: 'capital', owner: p, track, options },
      resume: 'main',
    });
    return changePhase(next, 'exp_choice', events);
  }
  const vertex = options[0] as number;
  events.push({ type: 'capital_claimed', player: p, track, vertex });
  return withExp(s, { metropolis: { ...X(s).metropolis, [track]: vertex } });
}

export function placeCapital(s: GameState, a: Of<'place_capital'>): StepResult {
  const c = X(s).choice;
  if (s.phase !== 'exp_choice' || c === null || c.kind !== 'capital')
    return fail('WRONG_PHASE', 'no capital to place');
  if (c.owner !== a.player) return fail('NOT_YOUR_TURN', 'not your choice');
  if (!c.options.includes(a.vertex)) return fail('BAD_CHOICE', 'choose one of your cities');
  const events: GameEvent[] = [
    { type: 'capital_claimed', player: a.player, track: c.track, vertex: a.vertex },
  ];
  const next = withExp(s, {
    metropolis: { ...X(s).metropolis, [c.track]: a.vertex },
    choice: null,
  });
  // a level bought between turns leaves the next player's roll to come
  const back = s.table !== undefined && s.lastRoll === null ? 'roll' : 'main';
  return { state: changePhase(next, back, events), events };
}

export function improve(s: GameState, a: Of<'improve'>): StepResult {
  const bad = buyBlock(s, a.player) ?? improveBlock(s, a.player, a.track);
  if (bad) return bad;
  const level = (X(s).improvements[a.player]?.[a.track] ?? 0) + 1;
  let next = moveCard(s, a.player, TRACK_COMMODITY[a.track], -improveCost(s, a.player, a.track));
  next = withExp(next, {
    improvements: X(next).improvements.map((r, i) =>
      i === a.player ? { ...r, [a.track]: level } : r,
    ),
    turnFx: { ...X(next).turnFx, discount: false },
  });
  const events: GameEvent[] = [{ type: 'improved', player: a.player, track: a.track, level }];
  // first to level 4 claims the capital; first to level 5 takes it from a level-4 holder
  const holder = capitalOwner(next, a.track);
  if (level >= CAPITAL_LEVEL && holder !== a.player) {
    const holderLevel = holder === null ? 0 : (X(next).improvements[holder]?.[a.track] ?? 0);
    if (holder === null || (level === MAX_IMPROVEMENT && holderLevel < MAX_IMPROVEMENT)) {
      next = withExp(next, { metropolis: { ...X(next).metropolis, [a.track]: null } });
      next = claimCapital(next, a.player, a.track, events);
    }
  }
  return { state: next, events };
}

export function buildRampart(s: GameState, a: Of<'build_rampart'>): StepResult {
  const bad = buyBlock(s, a.player);
  if (bad) return bad;
  const b = s.vertices[a.vertex];
  if (b === null || b === undefined || b.owner !== a.player || b.kind !== 'city')
    return fail('EXPANSION_RULE', 'a rampart goes under one of your cities');
  if (X(s).ramparts.includes(a.vertex)) return fail('OCCUPIED', 'this city has a rampart');
  if (rampartsOf(s, a.player) >= MAX_RAMPARTS) return fail('NO_PIECES', 'no ramparts left');
  if (!affords(s, a.player, RAMPART_COST)) return fail('CANNOT_AFFORD', 'need 2 brick');
  const next = withExp(payBank(s, a.player, RAMPART_COST), {
    ramparts: [...X(s).ramparts, a.vertex],
  });
  return {
    state: next,
    events: [{ type: 'rampart_built', player: a.player, vertex: a.vertex }],
  };
}

const onGenericHarbor = (s: GameState, p: PlayerId): boolean =>
  s.board.harbors.some(
    (h) => h.type === 'generic' && h.vertices.some((v) => s.vertices[v]?.owner === p),
  );

/**
 * Bank ratio for giving one kind of card. Commodities get 2:1 from Merchant Fleet or commerce
 * level 3, else 3:1 on a generic harbor; there are no commodity harbors.
 */
export function exchangeRatio(s: GameState, p: PlayerId, give: Card): number {
  if (!isCommodity(give)) return bankRatio(s, p, give);
  if (X(s).turnFx.winds.includes(give)) return 2;
  if ((X(s).improvements[p]?.commerce ?? 0) >= 3) return 2;
  return onGenericHarbor(s, p) ? 3 : 4;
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
