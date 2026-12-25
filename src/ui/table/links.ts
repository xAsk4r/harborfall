/**
 * The one home of everything about real cards: which ordinary card stands for which card of the
 * game, and what playing it touches. What the device and the players do is worded in the texts
 * (`card.<id>.device`, `card.<id>.people`). The notebook, the card window and
 * docs/design/card-links.md are all built from here.
 */
import {
  BOONS,
  bankSupply,
  isCommodity,
  type BoonId,
  type Card,
  type DevCard,
  type TableCard,
  type Track,
} from '../../engine';

export type CardColor = 'yellow' | 'blue' | 'green' | 'red';
export type Face =
  '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'skip' | 'reverse' | '+2';
export type Status = 'confirmed' | 'review';
export interface Link {
  readonly face: Face;
  readonly copies: number;
  readonly status: Status;
  /** Used when the boxes at hand have too few of `face`. */
  readonly instead?: Face;
}
/** What playing the card touches: the map, only the hands, this turn's dice or prices, or points. */
export type Touches = 'map' | 'hands' | 'turn' | 'points';
export interface CardEntry {
  readonly links: readonly Link[];
  /** Five or six players hold more development cards; these come from a second box. */
  readonly more?: readonly Link[];
  readonly touches: Touches;
}

const ok = (face: Face, copies = 2): Link => ({ face, copies, status: 'confirmed' });
const review = (face: Face, copies = 2): Link => ({ face, copies, status: 'review' });

export const DECK_COLOR: Readonly<Record<Track, CardColor>> = {
  academy: 'green',
  council: 'blue',
  commerce: 'yellow',
};

export const BOON_CARDS: Readonly<Record<BoonId, CardEntry>> = {
  // ---------- green: academy ----------
  fate_weaver: { links: [ok('2')], touches: 'turn' },
  mason_guild: { links: [ok('1', 1)], touches: 'map' },
  star_chart: { links: [ok('reverse')], touches: 'map' },
  deep_shaft: { links: [ok('9')], touches: 'hands' },
  canal_works: { links: [ok('3')], touches: 'hands' },
  paved_way: { links: [ok('+2')], touches: 'map' },
  healers_hall: { links: [ok('5')], touches: 'map' },
  scaffold: { links: [ok('skip')], touches: 'turn' },
  great_codex: { links: [ok('0', 1)], touches: 'points' },
  forge_master: { links: [ok('4')], touches: 'map' },
  // ---------- blue: council ----------
  royal_feast: { links: [ok('+2')], touches: 'hands' },
  rally: { links: [ok('6')], touches: 'map' },
  informant: {
    links: [
      ok('skip'),
      {
        face: 'skip',
        copies: 1,
        status: 'review',
        instead: '9',
      },
    ],
    touches: 'hands',
  },
  agitator: { links: [ok('8')], touches: 'hands' },
  envoy: { links: [ok('5')], touches: 'map' },
  turncoat: { links: [ok('reverse')], touches: 'map' },
  royal_charter: { links: [ok('0', 1)], touches: 'points' },
  tax_collector: { links: [ok('3')], touches: 'map' },
  palace_plot: { links: [ok('4')], touches: 'map' },
  // ---------- yellow: commerce ----------
  guild_claim: { links: [ok('1')], touches: 'hands' },
  trade_winds: { links: [ok('2')], touches: 'turn' },
  grand_broker: { links: [ok('+2')], touches: 'hands' },
  dock_levy: { links: [ok('reverse')], touches: 'hands' },
  caravan: {
    links: [review('3'), review('5'), review('6')],
    touches: 'map',
  },
  harvest_claim: {
    links: [review('4'), review('7')],
    touches: 'hands',
  },
};

/** The development cards of the base game: red. */
export const DEV_CARDS: Readonly<Record<DevCard, CardEntry>> = {
  knight: {
    links: (['1', '2', '3', '4', '5', '6', '7'] as const).map((f) => review(f)),
    more: (['1', '2', '3'] as const).map((f) => review(f)),
    touches: 'map',
  },
  victory_point: {
    links: [review('8'), review('9'), review('0', 1)],
    touches: 'points',
  },
  road_building: {
    links: [review('skip')],
    more: [review('skip', 1)],
    touches: 'map',
  },
  year_of_plenty: {
    links: [review('reverse')],
    more: [review('reverse', 1)],
    touches: 'hands',
  },
  monopoly: {
    links: [review('+2')],
    more: [review('+2', 1)],
    touches: 'hands',
  },
};

// ---------- ordinary playing cards; suits are ignored ----------
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';
export const PLAYING: Readonly<Record<Card, readonly Rank[]>> = {
  grain: ['A', '2'],
  wool: ['3', '4'],
  wood: ['5', '6'],
  brick: ['7', '8'],
  ore: ['9', '10'],
  fabric: ['Q'],
  ingot: ['J'],
  scroll: ['K'],
};

// ---------- what to fetch from the cupboard ----------
/** One classic box: per colour a single 0 and two of everything else, and eight wild cards. */
export const PER_BOX = (f: Face): number => (f === '0' ? 1 : 2);
export const FACES: readonly Face[] = [
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  'skip',
  'reverse',
  '+2',
];
export const WILDS_PER_BOX = 8;
export const COLORS: readonly CardColor[] = ['green', 'blue', 'yellow', 'red'];

export type TableGame = 'base' | 'expansion';
/** Every link in play for this game, with the colour it is drawn from. */
export function linksFor(
  game: TableGame,
  players: number,
): readonly (Link & { color: CardColor })[] {
  if (game === 'base')
    return Object.values(DEV_CARDS).flatMap((c) =>
      [...c.links, ...(players > 4 ? (c.more ?? []) : [])].map((l) => ({
        ...l,
        color: 'red' as const,
      })),
    );
  return BOONS.flatMap((b) =>
    BOON_CARDS[b.id].links.map((l) => ({ ...l, color: DECK_COLOR[b.deck] })),
  );
}
const isDev = (card: TableCard): card is DevCard => card in DEV_CARDS;
/** The colour a card is drawn from, and the cards that stand for it. */
export const linkOf = (card: TableCard): CardEntry & { readonly color: CardColor } =>
  isDev(card)
    ? { ...DEV_CARDS[card], color: 'red' }
    : { ...BOON_CARDS[card], color: colorOf(card) };
const colorOf = (id: BoonId): CardColor =>
  DECK_COLOR[BOONS.find((b) => b.id === id)?.deck ?? 'academy'];

export interface Packing {
  readonly decks: number;
  readonly boxes: number;
  /** Playing cards left out, per card of the game (all of them when the game has none). */
  readonly spare: Readonly<Record<Card, number>>;
  /** Faces left out per colour. */
  readonly aside: Readonly<
    Record<CardColor, readonly { readonly face: Face; readonly n: number }[]>
  >;
  /** Replacements in force, because the boxes hold too few of a face. */
  readonly swaps: readonly {
    readonly color: CardColor;
    readonly from: Face;
    readonly to: Face;
    readonly n: number;
  }[];
}
export function packing(game: TableGame, players: number): Packing {
  const cards = Object.keys(PLAYING) as Card[];
  const inPlay = (c: Card) => game === 'expansion' || !isCommodity(c);
  const perDeck = (c: Card) => PLAYING[c].length * 4;
  const decks = Math.max(
    ...cards.filter(inPlay).map((c) => Math.ceil(bankSupply(c, players) / perDeck(c))),
  );
  const spare = Object.fromEntries(
    cards.map((c) => [c, decks * perDeck(c) - (inPlay(c) ? bankSupply(c, players) : 0)]),
  ) as Record<Card, number>;

  const links = linksFor(game, players);
  const count = (replace: boolean) => {
    const need = new Map<string, number>();
    for (const l of links) {
      const face = replace && l.instead !== undefined ? l.instead : l.face;
      need.set(`${l.color} ${face}`, (need.get(`${l.color} ${face}`) ?? 0) + l.copies);
    }
    return need;
  };
  const boxesFor = (need: ReadonlyMap<string, number>) =>
    Math.max(...[...need].map(([k, n]) => Math.ceil(n / PER_BOX(k.split(' ')[1] as Face))));
  // a replacement is taken only when it saves a box
  const plain = boxesFor(count(false));
  const swapped = boxesFor(count(true));
  const replace = swapped < plain;
  const boxes = Math.min(plain, swapped);
  const need = count(replace);
  const aside = Object.fromEntries(
    COLORS.map((color) => [
      color,
      FACES.map((face) => ({
        face,
        n: boxes * PER_BOX(face) - (need.get(`${color} ${face}`) ?? 0),
      })).filter((x) => x.n > 0),
    ]),
  ) as unknown as Packing['aside'];
  const swaps = replace
    ? links.flatMap((l) =>
        l.instead === undefined
          ? []
          : [{ color: l.color, from: l.face, to: l.instead, n: l.copies }],
      )
    : [];
  return { decks, boxes, spare, aside, swaps };
}
