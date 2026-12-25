/** "I played a card": found by colour and sign, read, and then played on the map. */
import type { PlayerId, TableCard } from '../../engine';
import { button, h } from '../dom';
import { cardPart, t, tableCardName, tableCardText } from '../i18n';
import { explain, guarded, iconButton, seal } from '../parts';
import { colorName, faceName, tinted } from './faces';
import { COLORS, FACES, linkOf } from './links';
import type { CardView } from './view';

/** The faces that stand for a card, in the order people sort their hands. */
export const facesOf = (id: TableCard) =>
  linkOf(id)
    .links.map((l) => l.face)
    .filter((f, i, all) => all.indexOf(f) === i)
    .sort((a, b) => FACES.indexOf(a) - FACES.indexOf(b));

export const fan = (id: TableCard): HTMLElement =>
  h('span', { cls: 'signs' }, ...facesOf(id).map((f) => tinted(linkOf(id).color, f)));

/** Drawn cards that count for whoever holds them; a landmark is shown on one's own turn. */
const DRAWN: readonly TableCard[] = ['great_codex', 'royal_charter'];

export interface CardWindow {
  readonly el: HTMLElement;
  show(cards: readonly CardView[], player: PlayerId, seats: readonly PlayerId[]): void;
  hide(): void;
}

export function cardWindow(
  name: (p: number) => string,
  on: { play(card: TableCard, by: PlayerId): void; close(): void },
  say: (why: string) => void,
): CardWindow {
  const el = h('section', {
    cls: 'window panel solid pick-card',
    attrs: { role: 'dialog', 'data-act': 'tb-card-window' },
  });
  el.hidden = true;
  const head = (title: string): HTMLElement =>
    h(
      'header',
      {},
      h('h2', { text: title }),
      iconButton('close', t('dlg.close'), on.close, { cls: 'small shut' }),
    );

  const list = (cards: readonly CardView[], player: PlayerId, seats: readonly PlayerId[]): void => {
    const rows = COLORS.flatMap((color) => {
      const mine = cards
        .filter((c) => linkOf(c.id).color === color)
        .sort((a, b) => {
          const at = (c: CardView) => FACES.indexOf(facesOf(c.id)[0] ?? '0');
          return at(a) - at(b);
        });
      if (mine.length === 0) return [];
      return h(
        'div',
        { cls: 'hand-row', attrs: { role: 'group', 'aria-label': colorName(color) } },
        ...mine.map((c) =>
          h(
            'button',
            {
              cls: `hand-card${c.why === null ? '' : ' off'}`,
              aria: `${colorName(color)} ${facesOf(c.id).map(faceName).join(t('card.or'))}: ${tableCardName(c.id)}`,
              attrs: { type: 'button', 'data-act': `card-${c.id}` },
              on: { click: () => read(c) },
            },
            fan(c.id),
            h('span', { text: tableCardName(c.id) }),
          ),
        ),
      );
    });
    const read = (c: CardView): void => {
      const people = cardPart(c.id, 'people');
      const go = h('button', {
        cls: 'btn primary',
        text: t(c.id === 'victory_point' ? 'card.reveal' : 'card.play'),
        attrs: { type: 'button', 'data-act': 'card-play' },
        on: { click: guarded(() => on.play(c.id, player), say) },
      });
      explain(go, c.why);
      const drawn = DRAWN.includes(c.id);
      el.replaceChildren(
        head(tableCardName(c.id)),
        h(
          'div',
          { cls: 'card-read' },
          fan(c.id),
          h(
            'div',
            {},
            h('p', { cls: 'effect', text: tableCardText(c.id) }),
            people === null
              ? null
              : h('p', {}, h('b', { text: `${t('card.people')}: ` }), h('span', { text: people })),
          ),
        ),
        c.why === null ? '' : h('p', { cls: 'why', text: c.why }),
        drawn && c.why === null
          ? h(
              'div',
              { cls: 'drawn-by' },
              h('b', { text: t('card.who') }),
              ...seats.map((p) =>
                h(
                  'button',
                  {
                    cls: 'btn small',
                    attrs: { type: 'button', 'data-act': `card-by-${p}` },
                    on: { click: () => on.play(c.id, p) },
                  },
                  seal(p),
                  h('span', { text: name(p) }),
                ),
              ),
            )
          : '',
        h(
          'footer',
          {},
          button(t('card.back'), () => list(cards, player, seats), 'btn', {
            attrs: { 'data-act': 'card-back' },
          }),
          drawn ? null : go,
        ),
      );
      el.querySelector<HTMLElement>('footer .btn:last-child')?.focus({ preventScroll: true });
    };
    el.replaceChildren(head(t('card.pick')), ...rows);
  };
  return {
    el,
    hide() {
      el.hidden = true;
    },
    show(cards, player, seats) {
      el.setAttribute('aria-label', t('card.pick'));
      list(cards, player, seats);
      el.hidden = false;
      el.querySelector<HTMLElement>('.hand-card')?.focus({ preventScroll: true });
    },
  };
}
