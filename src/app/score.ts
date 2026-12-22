import { ISLAND_BONUS_VP, victoryPoints, type GameState, type PlayerId } from '../engine';
import type { ScorePart } from '../ui';

/**
 * Splits a player's engine score into the lines the HUD shows. Whatever the board does not explain
 * (victory cards, medals, the caravan) is the `cards` line, so the lines always add up.
 */
export function scoreParts(s: GameState, p: PlayerId): ScorePart[] {
  const mine = s.vertices.filter((b) => b?.owner === p);
  const cities = mine.filter((b) => b?.kind === 'city').length;
  const capitals = Object.values(s.exp?.metropolis ?? {}).filter(
    (v) => v !== null && s.vertices[v]?.owner === p,
  ).length;
  const parts: ScorePart[] = [
    { key: 'settlements', points: mine.length - cities },
    { key: 'cities', points: cities * 2 },
    { key: 'capitals', points: capitals * 2 },
    { key: 'islands', points: ISLAND_BONUS_VP * (s.sea?.bonus[p]?.length ?? 0) },
    { key: 'longest', points: s.awards.longestRoad === p ? 2 : 0 },
    { key: 'army', points: s.awards.largestArmy === p ? 2 : 0 },
  ];
  const known = parts.reduce((n, x) => n + x.points, 0);
  parts.push({ key: 'cards', points: victoryPoints(s, p) - known });
  return parts.filter((x) => x.points > 0);
}
