import { seatsOf } from '../state';
import type { GameState, PlayerId } from '../types';
import {
  COMMODITIES,
  COMMODITY_SUPPLY,
  KNIGHTS_PER_LEVEL,
  MAX_IMPROVEMENT,
  MAX_RAMPARTS,
  RAIDER_TRACK,
  TRACKS,
  CAPITAL_LEVEL,
} from './types';
import { X } from './util';
import { BOONS, BOON_HAND_LIMIT } from './progressCards';
import { deckOf, isVpBoon } from './deck';

/** Independent recount of expansion victory points straight from the raw state. */
export function recountVpExpansion(s: GameState, p: PlayerId): number {
  const x = X(s);
  let vp = 0;
  for (const b of s.vertices) if (b !== null && b.owner === p) vp += b.kind === 'city' ? 2 : 1;
  if (s.awards.longestRoad === p) vp += 2;
  for (const t of TRACKS) {
    const v = x.metropolis[t];
    if (v !== null && s.vertices[v]?.owner === p) vp += 2;
  }
  if (x.caravan !== null && x.caravan.owner === p) vp += 1;
  vp += (x.boonVp[p] ?? []).filter((c) => BOONS.some((b) => b.id === c && b.vp === 1)).length;
  return vp + (x.medals[p] ?? 0);
}

/** Expansion-only invariants; empty means everything holds. */
export function expansionInvariants(s: GameState): string[] {
  const bad: string[] = [];
  const x = X(s);
  for (const c of COMMODITIES) {
    const total = x.commodityBank[c] + x.commodities.reduce((n, h) => n + h[c], 0);
    if (total !== COMMODITY_SUPPLY)
      bad.push(`commodity ${c} total ${total} != ${COMMODITY_SUPPLY}`);
    if (x.commodityBank[c] < 0 || x.commodities.some((h) => h[c] < 0)) bad.push(`negative ${c}`);
  }
  const pending = x.choice?.kind === 'relocate' ? [x.choice.knight] : [];
  const all = [...x.knights, ...pending];
  for (const p of seatsOf(s)) {
    for (const level of [1, 2, 3]) {
      const n = all.filter((k) => k.owner === p && k.level === level).length;
      if (n > KNIGHTS_PER_LEVEL) bad.push(`p${p} has ${n} level-${level} knights`);
    }
    const r = x.ramparts.filter((v) => s.vertices[v]?.owner === p).length;
    if (r > MAX_RAMPARTS) bad.push(`p${p} has ${r} ramparts`);
    for (const t of TRACKS) {
      const lv = x.improvements[p]?.[t] ?? -1;
      if (lv < 0 || lv > MAX_IMPROVEMENT) bad.push(`p${p} ${t} level ${lv}`);
    }
  }
  const spots = new Set<number>();
  for (const k of x.knights) {
    if (spots.has(k.vertex)) bad.push(`two knights at ${k.vertex}`);
    spots.add(k.vertex);
    if (s.vertices[k.vertex] !== null) bad.push(`knight on a building at ${k.vertex}`);
    if (k.locked && !k.active) bad.push(`locked inactive knight at ${k.vertex}`);
  }
  for (const v of x.ramparts) {
    const b = s.vertices[v];
    if (b === null || b === undefined || b.kind !== 'city')
      bad.push(`rampart without a city at ${v}`);
  }
  if (new Set(x.ramparts).size !== x.ramparts.length) bad.push('duplicate rampart');
  if (!Number.isInteger(x.raiders) || x.raiders < 0 || x.raiders >= RAIDER_TRACK)
    bad.push(`raiders at ${x.raiders}`);
  if (x.medals.some((m) => m < 0)) bad.push('negative medals');
  if (s.devDeck.length > 0 || s.players.some((p) => p.devCards.length + p.newDevCards.length > 0))
    bad.push('development cards in expansion mode');
  if (s.awards.largestArmy !== null) bad.push('largest army in expansion mode');
  if ((s.phase === 'exp_choice') !== (x.choice !== null)) bad.push('choice/phase mismatch');
  bad.push(...boonInvariants(s));
  return bad;
}

/** Progress cards are conserved per deck; capitals sit on their holder's city; the caravan on land. */
function boonInvariants(s: GameState): string[] {
  const bad: string[] = [];
  const x = X(s);
  const held = [...x.boons.flat(), ...x.boonVp.flat()];
  for (const t of TRACKS) {
    const want = BOONS.filter((b) => b.deck === t).reduce((n, b) => n + b.count, 0);
    const have = x.decks[t].length + held.filter((c) => deckOf(c) === t).length;
    // a table's cards are real: tableInvariants asks for empty decks instead
    if (s.table === undefined && have !== want) bad.push(`${t} progress cards ${have} != ${want}`);
    if (x.decks[t].some((c) => deckOf(c) !== t)) bad.push(`foreign card in the ${t} deck`);
    const v = x.metropolis[t];
    if (v === null) continue;
    const b = s.vertices[v];
    if (b === null || b === undefined || b.kind !== 'city') bad.push(`${t} capital without a city`);
    else if ((x.improvements[b.owner]?.[t] ?? 0) < CAPITAL_LEVEL)
      bad.push(`${t} capital below level 4`);
  }
  const caps = TRACKS.map((t) => x.metropolis[t]).filter((v) => v !== null);
  if (new Set(caps).size !== caps.length) bad.push('two capitals on one city');
  if (x.boons.flat().some(isVpBoon)) bad.push('VP card in a hand');
  if (x.boonVp.flat().some((c) => !isVpBoon(c))) bad.push('non-VP card revealed');
  const shedding = x.choice?.kind === 'boon' ? x.choice.queue.map((q) => q.player) : [];
  x.boons.forEach((h, p) => {
    const pending = shedding.includes(p as PlayerId) || s.phase === 'game_over';
    if (h.length > BOON_HAND_LIMIT && p !== s.current && !pending)
      bad.push(`p${p} holds ${h.length} progress cards off-turn`);
  });
  if (x.caravan !== null && s.board.hexes[x.caravan.hex]?.terrain === 'desert')
    bad.push('caravan on the desert');
  return bad;
}
