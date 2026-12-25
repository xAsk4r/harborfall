import type { BoonId, DevCard, GameEvent, PlayerId } from '../engine';

/**
 * A beat of the event playback that the HUD may answer (banner, pulse, dice reveal). Ids only: the
 * words belong to the UI. This file stays free of Pixi, so the UI can import its types.
 */
export type Moment =
  /** Dice are in the air: the HUD must not show the result yet. */
  | { readonly kind: 'roll' }
  | { readonly kind: 'landed' }
  /** At a table: everybody has read the dice, which stay on the map. */
  | { readonly kind: 'read' }
  | { readonly kind: 'turn'; readonly player: PlayerId }
  | { readonly kind: 'route'; readonly player: PlayerId }
  | { readonly kind: 'army'; readonly player: PlayerId }
  /** Someone laid a card: everyone may read it. */
  | { readonly kind: 'played'; readonly player: PlayerId; readonly card: DevCard | BoonId }
  /** A flying card reached someone's hand or the bank. */
  | { readonly kind: 'arrive'; readonly who: PlayerId | 'bank' };

/** The moment an engine event stands for, or null when the HUD has nothing to add. */
export function momentOf(e: GameEvent): Moment | null {
  switch (e.type) {
    case 'turn_started':
      return { kind: 'turn', player: e.player };
    case 'longest_road_changed':
      return e.holder === null ? null : { kind: 'route', player: e.holder };
    case 'largest_army_changed':
      return e.holder === null ? null : { kind: 'army', player: e.holder };
    case 'dev_card_played':
    case 'boon_played':
      return { kind: 'played', player: e.player, card: e.card };
    default:
      return null;
  }
}

/** Time between two cards leaving, so that even a rich roll is dealt out within `total` ms. */
export function dealStep(events: readonly GameEvent[], step: number, total = 640): number {
  const cards = events.reduce(
    (n, e) =>
      e.type === 'resources_produced'
        ? n + e.amount
        : e.type === 'commodities_produced'
          ? n + Math.min(e.amount, 4)
          : n,
    0,
  );
  return Math.min(step, total / Math.max(1, cards));
}
