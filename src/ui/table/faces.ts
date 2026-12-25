/**
 * The real cards in people's hands, as we draw them ourselves: a colour with a number or a plain
 * sign, and the ranks of ordinary playing cards. No logo and no look of a real product.
 */
import type { Card } from '../../engine';
import { h } from '../dom';
import { cardName, t, type Key } from '../i18n';
import { icon } from '../icons';
import { drawing } from '../svg';
import { PLAYING, type CardColor, type Face } from './links';

const SIGN: Readonly<Partial<Record<Face, string>>> = {
  skip: '<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>',
  reverse: '<path d="M7 20V6M3.5 9.5 7 5.5l3.5 4M17 4v14M13.5 14.5l3.5 4 3.5-4"/>',
};

export const colorName = (c: CardColor): string => t(`color.${c}`);
/** The name people say for a card's sign; a number is its own name. */
export const faceName = (f: Face): string =>
  f === 'skip' || f === 'reverse' || f === '+2' ? t(`face.${f}` as Key) : f;

/** One coloured card; without a face, any card of that colour. */
export function tinted(color: CardColor, face: Face | null): HTMLElement {
  const sign = face === null ? undefined : SIGN[face];
  return h(
    'span',
    {
      cls: `tinted ${color}`,
      aria: face === null ? colorName(color) : `${faceName(face)} ${colorName(color)}`,
      attrs: { role: 'img', dir: 'ltr' },
    },
    face === null
      ? icon('boon')
      : sign
        ? drawing('sign', '0 0 24 24', sign)
        : h('b', { cls: face === '6' || face === '9' ? 'same' : '', text: face }),
  );
}

/** The playing cards that are worth `card`: any of them, of any suit. */
export const ranks = (card: Card): HTMLElement =>
  h(
    'span',
    { cls: 'ranks', attrs: { dir: 'ltr' } },
    ...PLAYING[card].map((r) => h('span', { cls: 'rank', text: r })),
  );

/** So many cards of one kind, with the playing cards to take. */
export const amount = (card: Card, n: number, pic: Node): HTMLElement =>
  h(
    'span',
    {
      cls: 'got-n',
      aria: `${n} ${cardName(card)}: ${PLAYING[card].join(t('card.or'))}`,
      attrs: { role: 'img', title: cardName(card) },
    },
    h('b', { text: String(n) }),
    pic,
    ranks(card),
  );
