/** What the box on the table holds: the real bank and the real development cards. */
import { BANK_PER_RESOURCE, DEV_DECK } from '../state';
import { COMMODITY_SUPPLY, type Card } from '../expansion/types';
import { isCommodity } from '../expansion/util';
import type { DevCard } from '../types';
import { SPECIAL_BUILD_SEATS } from './types';

/** Five and six players share a bigger box. */
const LARGE = { resource: 24, commodity: 18 } as const;
const LARGE_DEV: Readonly<Record<DevCard, number>> = {
  knight: 20,
  victory_point: 5,
  road_building: 3,
  year_of_plenty: 3,
  monopoly: 3,
};

/** Cards of one kind in the bank before anyone draws. */
export function bankSupply(card: Card, seats: number): number {
  const large = seats >= SPECIAL_BUILD_SEATS;
  if (isCommodity(card)) return large ? LARGE.commodity : COMMODITY_SUPPLY;
  return large ? LARGE.resource : BANK_PER_RESOURCE;
}

/** Development cards of one kind in the deck of the base game. */
export const devSupply = (card: DevCard, seats: number): number =>
  seats >= SPECIAL_BUILD_SEATS ? LARGE_DEV[card] : (DEV_DECK.find(([id]) => id === card)?.[1] ?? 0);
