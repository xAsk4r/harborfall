/** Playing a real card at a table: which cards may be played now, and what to choose next. */
import {
  BOONS,
  DEV_DECK,
  X,
  guideCard,
  type Action,
  type Card,
  type CardPick,
  type GameState,
  type PlayerId,
  type TableCard,
} from '../engine';
import {
  cardName,
  t,
  tableCardName,
  tableCardText,
  type ChoiceModel,
  type ChoiceOption,
} from '../ui';
import type { CardView } from '../ui/table/view';

export interface CardPlay {
  readonly card: TableCard;
  readonly player: PlayerId;
  readonly picks: readonly CardPick[];
}
export interface CardStep {
  readonly model: ChoiceModel;
  /** The lit places of the map, by the key the board knows them by. */
  readonly spots: ReadonlyMap<string, CardPick>;
  /** Plays the card at once: nothing is left to choose. */
  readonly done: Action | null;
  /** Plays it with less than it allows. */
  readonly finish: Action | null;
}

/** Why nobody can play `card` now; the guide has already said that it does not work. */
function whyNot(s: GameState, card: TableCard): string {
  if (s.phase === 'roll') return t('table.rollFirst');
  if (s.phase !== 'main') return t('table.finishFirst');
  if (card === 'fate_weaver') return t('card.whyBefore');
  if (s.exp === undefined) return t(s.devPlayed ? 'card.whyOne' : 'card.whyNothing');
  if (card === 'tax_collector' && !X(s).attacked) return t('table.robberWaits');
  return t('card.whyNothing');
}

/** Every card of this game, for the player on turn. */
export const cardsOf = (s: GameState): CardView[] =>
  (s.exp === undefined ? DEV_DECK.map(([id]) => id) : BOONS.map((b) => b.id)).map((id) => ({
    id,
    why: guideCard(s, s.current, id, []) ? null : whyNot(s, id),
  }));

const PLACES = ['hex', 'vertex', 'edge'] as const;
type Place = (typeof PLACES)[number];
const isPlace = (kind: string): kind is Place => (PLACES as readonly string[]).includes(kind);

/** What the open card asks for; null when it can no longer be played. */
export function cardStep(
  s: GameState,
  play: CardPlay,
  name: (p: PlayerId) => string,
): CardStep | null {
  const guide = guideCard(s, play.player, play.card, play.picks);
  if (!guide) return null;
  const { next, action } = guide;
  const board = next !== null && isPlace(next.kind);
  const option = (pick: CardPick): ChoiceOption => {
    switch (next?.kind) {
      case 'die':
        return { key: `die:${pick}`, label: t('choice.dieAria', { n: pick }) };
      case 'seat':
        return { key: `player:${pick}`, label: name(pick as PlayerId) };
      default:
        return { key: `res:${pick}`, label: cardName(pick as Card) };
    }
  };
  const more = play.picks.length > 0;
  return {
    model: {
      title: tableCardName(play.card),
      help:
        next?.kind === 'die'
          ? t(more ? 'card.dieSecond' : 'card.dieFirst')
          : more
            ? t(action ? 'card.another' : 'card.second')
            : `${tableCardText(play.card)}${board ? '.' : ''}`,
      options: next === null || board ? [] : next.options.map(option),
      board,
      finish: next !== null && action !== null,
      cancel: true,
    },
    spots: new Map(board ? next.options.map((id) => [`${next.kind}:${id}`, id] as const) : []),
    done: next === null ? action : null,
    finish: action,
  };
}

/** The choice behind a button's key, as `cardStep` named it. */
export const pickOf = (key: string): CardPick => {
  const val = key.slice(key.indexOf(':') + 1);
  return /^\d+$/.test(val) ? Number(val) : (val as Card);
};
