// PARKED on 2026-12-25: the group has not agreed yet, so nothing may be built from this.
// A draft: which colour-and-number card of an ordinary Uno pack stands for which card of the game,
// so friends can hold real cards. Each colour is one deck, and the copies match exactly.
import type { BoonId, DevCard, Track } from '../../../src/engine';

/** [what is printed on the card, how many of them go into the deck] */
export type Link = readonly [face: string, copies: 1 | 2];
export type PackColor = 'yellow' | 'blue' | 'green' | 'red';
export const DECK_COLOR: Readonly<Record<Track, PackColor>> = {
  commerce: 'yellow',
  council: 'blue',
  academy: 'green',
};
export const BOON_LINKS: Readonly<Record<BoonId, readonly Link[]>> = {
  caravan: [
    ['1', 2],
    ['2', 2],
    ['3', 2],
  ],
  harvest_claim: [
    ['4', 2],
    ['5', 2],
  ],
  dock_levy: [['6', 2]],
  grand_broker: [['7', 2]],
  trade_winds: [['8', 2]],
  guild_claim: [['9', 2]],
  tax_collector: [['1', 2]],
  turncoat: [['2', 2]],
  envoy: [['3', 2]],
  palace_plot: [['4', 2]],
  agitator: [['5', 2]],
  rally: [['6', 2]],
  royal_feast: [['7', 2]],
  informant: [
    ['8', 2],
    ['0', 1],
  ],
  royal_charter: [['9', 1]],
  fate_weaver: [['1', 2]],
  scaffold: [['2', 2]],
  star_chart: [['3', 2]],
  canal_works: [['4', 2]],
  healers_hall: [['5', 2]],
  deep_shaft: [['6', 2]],
  paved_way: [['7', 2]],
  forge_master: [['8', 2]],
  mason_guild: [['9', 1]],
  great_codex: [['0', 1]],
};
/** Base game with up to four players: the 25 red cards are exactly the 25 development cards. */
export const DEV_LINKS: Readonly<Record<DevCard, readonly Link[]>> = {
  knight: [
    ['1', 2],
    ['2', 2],
    ['3', 2],
    ['4', 2],
    ['5', 2],
    ['6', 2],
    ['7', 2],
  ],
  victory_point: [
    ['8', 2],
    ['9', 2],
    ['0', 1],
  ],
  road_building: [['skip', 2]],
  year_of_plenty: [['reverse', 2]],
  monopoly: [['+2', 2]],
};
