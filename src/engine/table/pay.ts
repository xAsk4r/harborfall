/** What a table must be told about cards: prices, and what the robber keeps from whom. */
import { COST } from '../core';
import { improveCost } from '../expansion/improvements';
import {
  ACTIVATE_COST,
  KNIGHT_COST,
  RAMPART_COST,
  TRACK_COMMODITY,
  type Card,
} from '../expansion/types';
import { TERRAIN_RESOURCE, seatsOf } from '../state';
import { topologyFor } from '../topology';
import { RESOURCES, type Action, type GameEvent, type GameState, type Hand } from '../types';
import type { CardCounts } from './types';

const NOTHING: CardCounts = {};

const counts = (h: Hand): CardCounts =>
  Object.fromEntries(RESOURCES.filter((r) => h[r] > 0).map((r) => [r, h[r]]));

/** The price of an action in the state it is taken from; empty when it is free. */
export function costOf(s: GameState, a: Action): CardCounts {
  const free = s.phase === 'road_building';
  switch (a.type) {
    case 'build_road':
      return free ? NOTHING : counts(COST.road);
    case 'build_ship':
      return free ? NOTHING : counts(COST.ship);
    case 'build_settlement':
      return counts(COST.settlement);
    case 'build_city':
      return counts(COST.city);
    case 'build_knight':
    case 'promote_knight':
      return counts(KNIGHT_COST);
    case 'activate_knight':
      return counts(ACTIVATE_COST);
    case 'build_rampart':
      return counts(RAMPART_COST);
    case 'improve': {
      const n = improveCost(s, a.player, a.track);
      return n > 0 ? { [TRACK_COMMODITY[a.track]]: n } : NOTHING;
    }
    case 'play_boon':
      return a.card === 'healers_hall' ? { grain: 1, ore: 2 } : NOTHING;
    default:
      return NOTHING;
  }
}

/** What a city takes from each terrain in cities and knights: resources, and maybe a commodity. */
export const CITY_YIELD: Readonly<Partial<Record<string, CardCounts>>> = {
  forest: { wood: 1, scroll: 1 },
  pasture: { wool: 1, fabric: 1 },
  mountains: { ore: 1, ingot: 1 },
  hills: { brick: 2 },
  fields: { grain: 2 },
};

/** The land the robber stands on, when its number was rolled: who gets nothing from it. */
export function blockedLand(s: GameState, total: number): GameEvent[] {
  const hex = s.board.hexes[s.robber];
  if (hex === undefined || hex.token !== total) return [];
  const res = TERRAIN_RESOURCE[hex.terrain];
  const around = topologyFor(s.board).hexVertices[s.robber] as readonly number[];
  return seatsOf(s).flatMap((player): GameEvent[] => {
    const lost: Partial<Record<Card, number>> = {};
    let gold = 0;
    for (const v of around) {
      const b = s.vertices[v];
      if (b === null || b === undefined || b.owner !== player) continue;
      const n = b.kind === 'city' ? 2 : 1;
      if (hex.terrain === 'gold') gold += n;
      if (res === null) continue;
      const cards: CardCounts =
        b.kind === 'city' && s.exp !== undefined
          ? (CITY_YIELD[hex.terrain] ?? NOTHING)
          : { [res]: n };
      for (const [c, k] of Object.entries(cards) as [Card, number][]) lost[c] = (lost[c] ?? 0) + k;
    }
    if (gold === 0 && Object.keys(lost).length === 0) return [];
    return [{ type: 'land_blocked', hex: s.robber, reason: 'robber', player, cards: lost, gold }];
  });
}
