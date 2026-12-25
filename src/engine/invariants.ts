import { longestRoadLength } from './awards';
import { expansionInvariants, recountVpExpansion } from './expansion/invariants';
import { seaInvariants } from './sea/invariants';
import { ISLAND_BONUS_VP } from './sea/types';
import { tableInvariants } from './table/invariants';
import { seatsOf, victoryPoints } from './state';
import { RESOURCES, type GameState, type PlayerId } from './types';

/** Independent recount of a player's points straight from the raw state. */
function recountVp(state: GameState, p: PlayerId): number {
  const island =
    ISLAND_BONUS_VP * (state.sea?.bonus[p]?.length ?? 0) + (state.table?.points[p] ?? 0);
  let vp = 0;
  for (const b of state.vertices) if (b !== null && b.owner === p) vp += b.kind === 'city' ? 2 : 1;
  if (state.exp !== undefined) return island + recountVpExpansion(state, p);
  const pl = state.players[p];
  for (const c of [...(pl?.devCards ?? []), ...(pl?.newDevCards ?? [])])
    if (c === 'victory_point') vp++;
  return (
    island +
    vp +
    (state.awards.longestRoad === p ? 2 : 0) +
    (state.awards.largestArmy === p ? 2 : 0)
  );
}

/** Returns human-readable violations; empty means every invariant holds. */
export function checkInvariants(state: GameState): string[] {
  const bad: string[] = [];
  for (const r of RESOURCES) {
    const total = state.bank[r] + state.players.reduce((n, p) => n + p.hand[r], 0);
    if (total !== 19) bad.push(`resource ${r} total ${total} != 19`);
    if (state.bank[r] < 0 || state.players.some((p) => p.hand[r] < 0)) bad.push(`negative ${r}`);
  }
  state.players.forEach((p, id) => {
    const own = state.vertices.filter((b) => b?.owner === id);
    const settlements = own.filter((b) => b?.kind === 'settlement').length;
    const cities = own.length - settlements;
    const roads = state.edges.filter((e) => e === id).length;
    if (p.piecesLeft.settlement + settlements !== 5) bad.push(`p${id} settlement pieces`);
    if (p.piecesLeft.city + cities !== 4) bad.push(`p${id} city pieces`);
    if (p.piecesLeft.road + roads !== 15) bad.push(`p${id} road pieces`);
    if (Object.values(p.piecesLeft).some((n) => n < 0)) bad.push(`p${id} negative pieces`);
    if (recountVp(state, id as PlayerId) !== victoryPoints(state, id as PlayerId))
      bad.push(`p${id} vp mismatch`);
  });
  if (
    !Number.isInteger(state.robber) ||
    state.robber < 0 ||
    state.robber >= state.board.hexes.length
  )
    bad.push('robber off board');
  const dev =
    state.devDeck.length +
    state.players.reduce((n, p) => n + p.devCards.length + p.newDevCards.length, 0);
  if (dev > 25) bad.push('more than 25 dev cards');
  const lr = state.awards.longestRoad;
  if (lr !== null) {
    const lens = seatsOf(state).map((p) => longestRoadLength(state, p));
    if ((lens[lr] as number) < 5 || lens.some((n, i) => i !== lr && n > (lens[lr] as number)))
      bad.push('longest road holder invalid');
  }
  if (state.exp !== undefined) bad.push(...expansionInvariants(state));
  if (state.sea !== undefined) bad.push(...seaInvariants(state));
  if (state.table !== undefined) bad.push(...tableInvariants(state, state.table));
  const la = state.awards.largestArmy;
  if (la !== null) {
    const k = state.players.map((p) => p.knightsPlayed);
    if ((k[la] as number) < 3 || k.some((n, i) => i !== la && n > (k[la] as number)))
      bad.push('largest army holder invalid');
  }
  if ((state.phase === 'game_over') !== (state.winner !== null)) bad.push('winner/phase mismatch');
  return bad;
}
