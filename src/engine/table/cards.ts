/**
 * Playing a real card, step by step. The device never knows who holds what: it answers "this card,
 * this player, now" with the next thing to choose, or with the action to play.
 */
import { playsOf } from '../expansion/cards';
import { BOONS, type BoonId } from '../expansion/progressCards';
import type { Card } from '../expansion/types';
import type { Action, DevCard, GameState, PlayerId } from '../types';
import { applyAction } from '../reducer';
import { isHandCard } from './types';

export type TableCard = BoonId | DevCard;
export type CardPick = number | Card;

export interface CardGuide {
  /** What to choose next. With an action beside it, choosing more is optional. */
  readonly next: {
    readonly kind: 'hex' | 'vertex' | 'edge' | 'seat' | 'die' | 'card';
    readonly options: readonly CardPick[];
  } | null;
  /** Plays the card with the choices so far. Later steps are the phases that follow it. */
  readonly action: Action | null;
}

type Kind = NonNullable<CardGuide['next']>['kind'];
type Play = Extract<Action, { type: 'play_boon' }>;

const POINT_CARDS: readonly TableCard[] = ['victory_point', 'great_codex', 'royal_charter'];

/** The choices inside a play, in the order they are asked; two hexes may come in either order. */
function picksOf(a: Play): { kind: Kind; orders: readonly (readonly CardPick[])[] } {
  if ('dice' in a) return { kind: 'die', orders: [a.dice] };
  if ('hexes' in a) return { kind: 'hex', orders: [a.hexes, [a.hexes[1], a.hexes[0]]] };
  if ('vertices' in a) return { kind: 'vertex', orders: [a.vertices] };
  if ('vertex' in a) return { kind: 'vertex', orders: [[a.vertex]] };
  if ('hex' in a) return { kind: 'hex', orders: [[a.hex]] };
  if ('edge' in a) return { kind: 'edge', orders: [[a.edge]] };
  if ('target' in a) return { kind: 'seat', orders: [[a.target]] };
  if ('kind' in a) return { kind: 'card', orders: [[a.kind]] };
  return { kind: 'card', orders: [[]] };
}

/** One action without choices, when the rules allow it now. */
function single(s: GameState, action: Action): CardGuide | null {
  return applyAction(s, action).ok ? { next: null, action } : null;
}

/** The guide for `card` after `picks`; null when it cannot be played now or not that way. */
export function guideCard(
  s: GameState,
  player: PlayerId,
  card: TableCard,
  picks: readonly CardPick[],
): CardGuide | null {
  if (s.table === undefined || s.phase.startsWith('setup')) return null;
  const boon = BOONS.some((b) => b.id === card);
  if (boon !== (s.exp !== undefined)) return null;
  if (POINT_CARDS.includes(card)) return single(s, { type: 'add_points', player, amount: 1 });
  if (isHandCard(card)) return single(s, { type: 'play_by_hand', player, card });
  if (card === 'knight') return single(s, { type: 'play_knight', player });
  if (card === 'road_building') return single(s, { type: 'play_road_building', player });
  if (player !== s.current) return null;

  const options = new Set<CardPick>();
  let kind: Kind = 'card';
  let action: Action | null = null;
  for (const a of playsOf(s, player, card as Play['card'])) {
    const p = picksOf(a);
    for (const order of p.orders) {
      if (picks.some((x, i) => order[i] !== x)) continue;
      const more = order[picks.length];
      if (more === undefined) action = a;
      else {
        kind = p.kind;
        options.add(more);
      }
    }
  }
  if (action === null && options.size === 0) return null;
  return { next: options.size === 0 ? null : { kind, options: [...options] }, action };
}
