/**
 * The build and trade buttons of the bot game: which ones a game has, what each costs, and why one
 * is off. No rules here: whether an action is allowed comes with the model.
 */
import {
  ACTIVATE_COST,
  BUILD_COSTS,
  KNIGHT_COST,
  RAMPART_COST,
  type Card,
  type Hand,
} from '../engine';
import { t } from './i18n';
import type { HudModel } from './model';

export type TileId =
  | 'road'
  | 'ship'
  | 'settlement'
  | 'city'
  | 'buyDev'
  | 'x-knights'
  | 'x-rampart'
  | 'moveShip'
  | 'trade';

const NEEDS: Readonly<Partial<Record<TileId, 'base' | 'expansion' | 'sea'>>> = {
  ship: 'sea',
  buyDev: 'base',
  'x-knights': 'expansion',
  'x-rampart': 'expansion',
  moveShip: 'sea',
};
const ORDER: readonly TileId[] = [
  'road',
  'ship',
  'settlement',
  'city',
  'buyDev',
  'x-knights',
  'x-rampart',
  'moveShip',
  'trade',
];

export const tilesFor = (m: Pick<HudModel, 'x' | 'sea'>): TileId[] =>
  ORDER.filter((id) => {
    const needs = NEEDS[id];
    if (needs === 'sea') return m.sea !== undefined;
    return needs === undefined || (needs === 'expansion') === (m.x !== undefined);
  });

export const COSTS: Readonly<Partial<Record<TileId, Hand>>> = {
  road: BUILD_COSTS.road,
  ship: BUILD_COSTS.ship,
  settlement: BUILD_COSTS.settlement,
  city: BUILD_COSTS.city,
  buyDev: BUILD_COSTS.dev,
  'x-knights': KNIGHT_COST,
  'x-rampart': RAMPART_COST,
};

/** Everything the viewer can pay with. */
export const purse = (m: HudModel): Partial<Record<Card, number>> => ({
  ...m.hand,
  ...m.x?.commodities,
});

const pays = (hand: Hand, cost: Hand): boolean =>
  (Object.keys(cost) as (keyof Hand)[]).every((r) => hand[r] >= cost[r]);

export function allowed(m: HudModel, id: TileId): boolean {
  if (id === 'x-knights') return m.x?.can.knights ?? false;
  if (id === 'x-rampart') return m.x?.can.rampart ?? false;
  if (id === 'trade') return m.can.trade || (m.x?.can.exchange ?? false);
  return m.can[id];
}

/** Why the button does nothing now, in the player's words; null when it works. */
export function whyNot(m: HudModel, id: TileId): string | null {
  if (allowed(m, id)) return null;
  if (!m.open) return m.status;
  const left = m.players.find((p) => p.you)?.piecesLeft;
  const pieces =
    id === 'ship'
      ? m.sea?.shipsLeft
      : id === 'road' || id === 'settlement' || id === 'city'
        ? left?.[id]
        : undefined;
  if (pieces === 0) return t('build.none');
  if (id === 'buyDev' && m.deck === 0) return t('table.deckEmpty');
  const cost = COSTS[id];
  const canPay =
    cost === undefined ||
    pays(m.hand, cost) ||
    // the same button also wakes a knight, which costs less
    (id === 'x-knights' && pays(m.hand, ACTIVATE_COST));
  if (!canPay) return t('err.CANNOT_AFFORD');
  return id === 'trade' || id === 'buyDev' || id === 'moveShip' ? t('err.generic') : t('spot.none');
}
