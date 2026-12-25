/**
 * What stands on the pages of the notebook. Every number comes from the engine or from `links.ts`;
 * only the sentences are written, in the texts under `book.`.
 */
import {
  BOONS,
  BOON_HAND_LIMIT,
  CAPITAL_BONUS,
  CAPITAL_LEVEL,
  CARAVAN_VP,
  COMMODITIES,
  DEV_DECK,
  HAND_LIMIT,
  ISLAND_BONUS_VP,
  LARGEST_ARMY_MIN,
  LONGEST_ROAD_MIN,
  MAX_RAMPARTS,
  RAIDER_TRACK,
  RAMPART_BONUS,
  RESOURCES,
  SPECIAL_BUILD_SEATS,
  bankSupply,
  type Card,
  type TableCard,
} from '../../engine';
import { cardPart, t, tableCardName, tableCardText, type Key } from '../i18n';
import {
  FACES,
  PLAYING,
  linkOf,
  type CardColor,
  type Link,
  type Rank,
  type Touches,
} from './links';

/** The game the notebook lies next to. */
export interface BookGame {
  readonly expansion: boolean;
  readonly sea: boolean;
  readonly seats: number;
  readonly target: number;
}

export const PAGES = [
  'prep',
  'ranks',
  'green',
  'blue',
  'yellow',
  'red',
  'costs',
  'turn',
  'setup',
  'seven',
  'notes',
] as const;
export type PageId = (typeof PAGES)[number];

// ---------- cards ----------
export interface CardRow {
  readonly id: TableCard;
  readonly name: string;
  readonly text: string;
  readonly count: number;
  readonly links: readonly Link[];
  readonly touches: Touches;
  /** A link the table has not agreed on yet. */
  readonly review: boolean;
  readonly note: string | null;
}

/** Same face from two boxes: one link with all its copies. */
const merged = (links: readonly Link[]): Link[] =>
  FACES.flatMap((face) => {
    const same = links.filter((l) => l.face === face);
    const [first] = same;
    return first ? [{ ...first, copies: same.reduce((n, l) => n + l.copies, 0) }] : [];
  });

/** In the order people sort their hands, so a card is found by its sign. */
const first = (r: CardRow): number => FACES.indexOf(r.links[0]?.face ?? '0');
export const cardRows = (color: CardColor, seats: number): CardRow[] =>
  [...BOONS.map((b) => b.id), ...DEV_DECK.map(([id]) => id)]
    .flatMap((id) => {
      const entry = linkOf(id);
      if (entry.color !== color) return [];
      const all = [...entry.links, ...(seats >= SPECIAL_BUILD_SEATS ? (entry.more ?? []) : [])];
      return {
        id,
        name: tableCardName(id),
        text: tableCardText(id),
        count: all.reduce((n, l) => n + l.copies, 0),
        links: merged(all),
        touches: entry.touches,
        review: all.some((l) => l.status === 'review'),
        note: cardPart(id, 'note'),
      };
    })
    .sort((a, b) => first(a) - first(b));

export interface BankRow {
  readonly card: Card;
  readonly ranks: readonly Rank[];
  readonly count: number;
}
export const bankRows = (g: Pick<BookGame, 'expansion' | 'seats'>): BankRow[] =>
  [...RESOURCES, ...(g.expansion ? COMMODITIES : [])].map((card) => ({
    card,
    ranks: PLAYING[card],
    count: bankSupply(card, g.seats),
  }));

// ---------- points ----------
export interface PointRow {
  readonly id: string;
  readonly label: string;
  readonly points: number;
}
export function pointRows(g: BookGame): PointRow[] {
  const row = (id: string, points: number, vars: Readonly<Record<string, number>> = {}) => ({
    id,
    label: t(`book.points.${id}` as Key, vars),
    points,
  });
  return [
    row('settlement', 1),
    row('city', 2),
    row(g.sea ? 'route' : 'longest', 2, { n: LONGEST_ROAD_MIN }),
    ...(g.expansion
      ? [
          row('capital', CAPITAL_BONUS),
          row('medal', 1),
          row('caravan', CARAVAN_VP),
          row('codex', 1),
        ]
      : [row('army', 2, { n: LARGEST_ARMY_MIN }), row('landmark', 1)]),
    ...(g.sea ? [row('island', ISLAND_BONUS_VP)] : []),
  ].map((r) => (r.id === 'route' ? { ...r, id: 'longest' } : r));
}

// ---------- rules ----------
export interface Rules {
  readonly title: string | null;
  readonly lines: readonly string[];
}

export function rulesOf(page: 'turn' | 'setup' | 'seven', g: BookGame): Rules[] {
  const x = g.expansion;
  const say = (id: string, vars: Readonly<Record<string, string | number>> = {}): string =>
    t(`book.${page}.${id}` as Key, vars);
  const when = (on: boolean, ...lines: readonly string[]): readonly string[] => (on ? lines : []);
  switch (page) {
    case 'turn':
      return [
        {
          title: null,
          lines: [
            say(x ? 'beforeX' : 'before', { card: tableCardName(x ? 'fate_weaver' : 'knight') }),
            say('roll'),
            ...when(x, say('event')),
            say(x ? 'takeX' : 'take'),
            say('short'),
            say('trade'),
            ...(x ? [say('cardsX', { n: BOON_HAND_LIMIT })] : [say('cards')]),
            ...when(g.seats >= SPECIAL_BUILD_SEATS, say('special')),
            say('win', { n: g.target }),
          ],
        },
      ];
    case 'setup':
      return [
        {
          title: null,
          lines: [
            say('bank'),
            say('piles'),
            say('first'),
            say(x ? 'secondX' : 'second'),
            say('gap'),
            ...when(g.sea, say('sea')),
            say('start'),
          ],
        },
      ];
    case 'seven':
      return [
        {
          title: say('title'),
          lines: [
            say('limit', { n: HAND_LIMIT }),
            ...when(x, say('rampart', { n: RAMPART_BONUS, max: MAX_RAMPARTS })),
            say('robber'),
            ...when(g.sea, say('pirate')),
            ...when(x, say('locked')),
          ],
        },
        ...(x
          ? [
              {
                title: say('raid'),
                lines: [
                  say('sail', { n: RAIDER_TRACK }),
                  say('power'),
                  say('held'),
                  say('lost'),
                  say('rest'),
                ],
              },
              {
                title: say('gate'),
                lines: [
                  say('draw'),
                  say('levels', { a: 1, b: 2 }),
                  say('capital', { n: CAPITAL_LEVEL }),
                ],
              },
            ]
          : []),
      ];
  }
}
