/**
 * The notebook beside the map: which real card stands for what, prices, the order of a turn and our
 * own notes. A page is built when it is opened; what is on it comes from `pages.ts`.
 */
import {
  ACTIVATE_COST,
  BUILD_COSTS,
  KNIGHT_COST,
  MAX_IMPROVEMENT,
  RAMPART_COST,
  TRACKS,
  type Track,
} from '../../engine';
import { h } from '../dom';
import { cardName, t, trackName } from '../i18n';
import {
  goods,
  goodsOf,
  iconButton,
  options,
  price,
  toggle,
  trackPicture,
  type Price,
} from '../parts';
import { colorName, faceName, ranks, tinted } from './faces';
import { COLORS, DECK_COLOR, WILDS_PER_BOX, packing, type CardColor } from './links';
import {
  PAGES,
  bankRows,
  cardRows,
  pointRows,
  rulesOf,
  type BookGame,
  type CardRow,
  type PageId,
  type Rules,
} from './pages';
import type { Sheet, TableKind } from './sheets';

/** Our own words about our own rules; the device keeps them. */
export interface Notes {
  read(): string;
  write(text: string): void;
}
/** A page: what stands beside its title, and below it. */
interface Page {
  readonly title: string;
  readonly tools?: readonly Node[];
  readonly body: readonly (Node | null)[];
}

const isColor = (id: PageId): id is CardColor => (COLORS as readonly string[]).includes(id);
const deckOfColor = (c: CardColor): Track | null => TRACKS.find((k) => DECK_COLOR[k] === c) ?? null;
const times = (n: number): HTMLElement =>
  h('small', { text: t('book.times', { n }), attrs: { dir: 'ltr' } });

// ---------- the pages ----------
function costs(g: BookGame): Page {
  const row = (label: string, need: Price) => h('li', {}, h('span', { text: label }), price(need));
  const block = (title: string, ...kids: Node[]) =>
    h('section', {}, h('h3', { text: title }), ...kids);
  return {
    title: t('book.costs'),
    body: [
      h(
        'div',
        { cls: 'columns' },
        h(
          'div',
          {},
          block(
            t('hud.costsTitle'),
            h(
              'ul',
              { cls: 'cost-list' },
              row(t('hud.costsRoad'), BUILD_COSTS.road),
              g.sea ? row(t('hud.costsShip'), BUILD_COSTS.ship) : null,
              row(t('hud.costsSettlement'), BUILD_COSTS.settlement),
              row(t('hud.costsCity'), BUILD_COSTS.city),
              ...(g.expansion
                ? [
                    row(t('x.costKnight'), KNIGHT_COST),
                    row(t('x.costActivate'), ACTIVATE_COST),
                    row(t('x.costRampart'), RAMPART_COST),
                  ]
                : [row(t('hud.costsDev'), BUILD_COSTS.dev)]),
            ),
          ),
          block(
            t('book.points'),
            h(
              'ul',
              { cls: 'points-list' },
              ...pointRows(g).map((p) =>
                h('li', {}, h('span', { text: p.label }), h('b', { text: String(p.points) })),
              ),
            ),
          ),
        ),
        h(
          'div',
          {},
          g.expansion
            ? block(
                t('x.chart'),
                h('p', { cls: 'hint', text: t('table.ladder') }),
                ...TRACKS.map((k) =>
                  h(
                    'section',
                    { cls: `ladder ${k}` },
                    trackPicture(k),
                    h('b', { cls: 'track-name', text: trackName(k) }),
                    h(
                      'ol',
                      {},
                      ...Array.from({ length: MAX_IMPROVEMENT }, (_, i) =>
                        h(
                          'li',
                          { aria: `${i + 1} ${cardName(goodsOf(k))}` },
                          h('b', { text: String(i + 1) }),
                          goods(goodsOf(k)),
                        ),
                      ),
                    ),
                    h('small', { text: t(`trackAbility.${k}`) }),
                  ),
                ),
              )
            : null,
          block(
            t('book.bank'),
            h(
              'ul',
              { cls: 'steps-list' },
              ...(['bank4', 'bank3', 'bank2'] as const).map((k) =>
                h('li', { text: t(`book.${k}`) }),
              ),
            ),
          ),
        ),
      ),
    ],
  };
}

const ranksPage = (g: BookGame): Page => ({
  title: t('book.ranks'),
  body: [
    h('p', { cls: 'hint', text: t('book.suits') }),
    h(
      'ul',
      { cls: 'worth' },
      ...bankRows(g).map((r) =>
        h(
          'li',
          { attrs: { 'data-card': r.card } },
          ranks(r.card),
          goods(r.card),
          h('b', { text: cardName(r.card) }),
          h('span', { text: t('book.inBank', { n: r.count }) }),
        ),
      ),
    ),
  ],
});

const rulesPage = (id: 'turn' | 'setup' | 'seven', g: BookGame): Page => {
  const block = (r: Rules) =>
    h(
      'section',
      {},
      r.title === null ? null : h('h3', { text: r.title }),
      h(
        id === 'seven' ? 'ul' : 'ol',
        { cls: 'steps-list' },
        ...r.lines.map((text) => h('li', { text })),
      ),
    );
  const parts = rulesOf(id, g).map(block);
  return {
    title: t(`book.${id}`),
    body: [parts.length === 1 ? (parts[0] ?? null) : h('div', { cls: 'columns three' }, ...parts)],
  };
};

function entry(color: CardColor, r: CardRow): HTMLElement {
  return h(
    'li',
    { cls: 'entry', attrs: { 'data-card': r.id } },
    h(
      'span',
      { cls: 'faces' },
      h('span', { cls: 'signs' }, ...r.links.map((l) => tinted(color, l.face))),
      times(r.count),
    ),
    h('h3', { text: r.name }),
    h('p', { text: r.text }),
    h(
      'footer',
      {},
      h('span', { cls: 'touch', text: t(`book.touch.${r.touches}`) }),
      r.review ? h('span', { cls: 'review', text: t('book.review') }) : null,
    ),
    r.note === null ? null : h('small', { cls: 'note', text: r.note }),
  );
}

/** Counting out the piles before the evening, for any game and number of people. */
function prep(g: BookGame, again: (next: BookGame) => void): Page {
  const game = g.expansion ? 'expansion' : 'base';
  const p = packing(game, g.seats);
  const out = (c: CardColor) => {
    const all = p.aside[c].reduce((n, x) => n + x.n, 0) === (100 / COLORS.length) * p.boxes;
    return h(
      'li',
      {},
      h('b', { cls: 'name', text: t(`book.${c}`) }),
      ...(all
        ? [tinted(c, null), h('span', { text: t('book.all') })]
        : p.aside[c].map((x) => h('span', { cls: 'out' }, tinted(c, x.face), times(x.n)))),
    );
  };
  const big = (n: number, label: string) =>
    h('p', { cls: 'need-big' }, h('b', { text: String(n) }), h('span', { text: label }));
  return {
    title: t('book.prep'),
    tools: [
      options({
        name: 'book-game',
        legend: t('book.which'),
        values: ['expansion', 'base'] as const,
        value: game,
        label: (v) => t(`mode.${v}`),
        kind: 'segment',
        onChange: (v) => again({ ...g, expansion: v === 'expansion' }),
      }).el,
      options({
        name: 'book-seats',
        legend: t('table.players'),
        values: ['4', '6'] as const,
        value: g.seats > 4 ? '6' : '4',
        label: (v) => t(v === '4' ? 'book.few' : 'book.many'),
        kind: 'segment',
        onChange: (v) => again({ ...g, seats: Number(v) }),
      }).el,
    ],
    body: [
      h(
        'div',
        { cls: 'columns' },
        h(
          'section',
          {},
          big(p.decks, t('book.decks')),
          h(
            'ul',
            { cls: 'bank' },
            h(
              'li',
              { cls: 'head' },
              h('small', { text: t('book.bankPile') }),
              h('small', { text: t('book.spare') }),
            ),
            ...bankRows(g).map((r) =>
              h(
                'li',
                {},
                goods(r.card),
                h('b', { text: cardName(r.card) }),
                ranks(r.card),
                h('b', { cls: 'n', text: String(r.count) }),
                h('span', { text: String(p.spare[r.card]) }),
              ),
            ),
          ),
          g.expansion ? null : h('p', { cls: 'hint', text: t('book.noCourt') }),
        ),
        h(
          'section',
          {},
          big(p.boxes, t(p.boxes === 1 ? 'book.box' : 'book.boxes')),
          h('h3', { text: t('book.aside') }),
          h('p', { cls: 'hint', text: t('book.asideNote', { n: WILDS_PER_BOX * p.boxes }) }),
          h('ul', { cls: 'aside' }, ...COLORS.map(out)),
          ...p.swaps.map((s) =>
            h(
              'p',
              { cls: 'stand-in' },
              tinted(s.color, s.to),
              h('span', {
                text: t('book.swap', {
                  to: faceName(s.to),
                  from: faceName(s.from),
                  color: colorName(s.color),
                }),
              }),
              h('span', { cls: 'review', text: t('book.review') }),
            ),
          ),
        ),
      ),
    ],
  };
}

function notesPage(notes: Notes): Page {
  const field = h('textarea', {
    cls: 'field notes',
    aria: t('book.notes'),
    attrs: { 'data-act': 'book-notes', placeholder: t('book.notesHint') },
  });
  field.value = notes.read();
  // saved with every letter: nobody looks for a button before closing a notebook
  field.addEventListener('input', () => notes.write(field.value));
  // Escape closes the notebook, every other key belongs to the text
  field.addEventListener('keydown', (e) => e.key !== 'Escape' && e.stopPropagation());
  return { title: t('book.notes'), body: [h('p', { cls: 'hint', text: t('book.kept') }), field] };
}

// ---------- the notebook ----------
export function bookSheet(kind: TableKind, notes: Notes, close: () => void): Sheet {
  let game: BookGame | null = null;
  let counted: BookGame | null = null;
  let picked: PageId | null = null;
  let shown = '';
  let onlyReview = false;
  const tabs = new Map(
    PAGES.map((id) => [
      id,
      h('button', {
        cls: `page-tab of-${id}`,
        text: t(`book.${id}`),
        attrs: {
          type: 'button',
          role: 'tab',
          'data-act': `page-${id}`,
          'aria-controls': 'book-page',
        },
        on: {
          click: () => {
            picked = id;
            show(id);
          },
        },
      }),
    ]),
  );
  const page = h('div', { cls: 'page', attrs: { role: 'tabpanel', id: 'book-page' } });

  function colour(id: CardColor, g: BookGame): Page {
    const rows = cardRows(id, g.seats);
    const deck = deckOfColor(id);
    const list = h('ul', { cls: 'entries' });
    const fill = () =>
      list.replaceChildren(...rows.filter((r) => !onlyReview || r.review).map((r) => entry(id, r)));
    fill();
    const here = (deck !== null) === g.expansion;
    return {
      title: `${t(`book.${id}`)}: ${deck ? trackName(deck) : t('book.devs')}`,
      tools: rows.some((r) => r.review)
        ? [
            toggle({
              id: 'book-review',
              label: t('book.onlyReview'),
              on: onlyReview,
              onChange: (on) => {
                onlyReview = on;
                fill();
              },
            }).el,
          ]
        : [],
      body: [here ? null : h('p', { cls: 'hint', text: t('book.notHere') }), list],
    };
  }

  function make(id: PageId, g: BookGame): Page {
    if (isColor(id)) return colour(id, g);
    switch (id) {
      case 'prep':
        return prep(counted ?? g, (next) => {
          counted = next;
          show('prep');
          page.querySelector<HTMLElement>('input:checked')?.focus({ preventScroll: true });
        });
      case 'ranks':
        return ranksPage(g);
      case 'costs':
        return costs(g);
      case 'notes':
        return notesPage(notes);
      default:
        return rulesPage(id, g);
    }
  }

  function show(id: PageId): void {
    if (!game) return;
    shown = id;
    const { title, tools = [], body } = make(id, game);
    for (const [k, tab] of tabs) {
      tab.setAttribute('aria-selected', String(k === id));
      if (k === id) tab.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
    page.className = `page of-${id}`;
    page.setAttribute('aria-label', title);
    page.replaceChildren(
      h('header', {}, h('h2', { text: title }), ...tools),
      ...body.filter((n) => n !== null),
    );
    page.scrollTop = 0;
  }

  const el = h(
    'section',
    { cls: 'solid sheet-book', attrs: { 'aria-label': t('table.book') } },
    h(
      'nav',
      { cls: 'pages', attrs: { role: 'tablist', 'aria-orientation': 'vertical' } },
      ...tabs.values(),
    ),
    page,
    iconButton('close', t('book.close'), close, { cls: 'small shut' }),
  );
  return {
    el,
    update(m) {
      game = { ...kind, seats: m.seats.length, target: m.target };
      // until somebody turns a page: counting out before the game, prices during it
      const first = picked ?? (m.setup ? 'prep' : 'costs');
      if (first !== shown) show(first);
    },
  };
}
