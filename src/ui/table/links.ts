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
export interface Link {
  readonly face: Face;
  readonly copies: number;
}
/** What playing the card touches: the map, only the hands, this turn's dice or prices, or points. */
export type Touches = 'map' | 'hands' | 'turn' | 'points';
export interface CardEntry {
  readonly links: readonly Link[];
  /** Five or six players hold more development cards; these come from a second box. */
  readonly more?: readonly Link[];
  readonly touches: Touches;
}

const of = (face: Face, copies = 2): Link => ({ face, copies });

export const DECK_COLOR: Readonly<Record<Track, CardColor>> = {
  academy: 'green',
  council: 'blue',
  commerce: 'yellow',
};

export const BOON_CARDS: Readonly<Record<BoonId, CardEntry>> = {
  // ---------- green: academy ----------
  fate_weaver: { links: [of('2')], touches: 'turn' },
  mason_guild: { links: [of('1', 1)], touches: 'map' },
  star_chart: { links: [of('reverse')], touches: 'map' },
  deep_shaft: { links: [of('9')], touches: 'hands' },
  canal_works: { links: [of('3')], touches: 'hands' },
  paved_way: { links: [of('+2')], touches: 'map' },
  healers_hall: { links: [of('5')], touches: 'map' },
  scaffold: { links: [of('skip')], touches: 'turn' },
  great_codex: { links: [of('0', 1)], touches: 'points' },
  forge_master: { links: [of('4')], touches: 'map' },
  // ---------- blue: council ----------
  royal_feast: { links: [of('+2')], touches: 'hands' },
  rally: { links: [of('6')], touches: 'map' },
  // three copies, and a classic box has two blue skips
  informant: { links: [of('skip'), of('9', 1)], touches: 'hands' },
  agitator: { links: [of('8')], touches: 'hands' },
  envoy: { links: [of('5')], touches: 'map' },
  turncoat: { links: [of('reverse')], touches: 'map' },
  royal_charter: { links: [of('0', 1)], touches: 'points' },
  tax_collector: { links: [of('3')], touches: 'map' },
  palace_plot: { links: [of('4')], touches: 'map' },
  // ---------- yellow: commerce ----------
  guild_claim: { links: [of('1')], touches: 'hands' },
  trade_winds: { links: [of('2')], touches: 'turn' },
  grand_broker: { links: [of('+2')], touches: 'hands' },
  dock_levy: { links: [of('reverse')], touches: 'hands' },
  caravan: { links: [of('3'), of('5'), of('6')], touches: 'map' },
  harvest_claim: { links: [of('4'), of('7')], touches: 'hands' },
};

/**
 * The development cards of the base game: red. The draw-two is the card that takes two from the bank,
 * and the reverse turns everyone's cards towards one player.
 */
export const DEV_CARDS: Readonly<Record<DevCard, CardEntry>> = {
  knight: {
    links: (['1', '2', '3', '4', '5', '6', '7'] as const).map((f) => of(f)),
    more: (['1', '2', '3'] as const).map((f) => of(f)),
    touches: 'map',
  },
  victory_point: {
    links: [of('8'), of('9'), of('0', 1)],
    touches: 'points',
  },
  road_building: {
    links: [of('skip')],
    more: [of('skip', 1)],
    touches: 'map',
  },
  year_of_plenty: {
    links: [of('+2')],
    more: [of('+2', 1)],
    touches: 'hands',
  },
  monopoly: {
    links: [of('reverse')],
    more: [of('reverse', 1)],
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

  const need = new Map<string, number>();
  for (const l of linksFor(game, players)) {
    const key = `${l.color} ${l.face}`;
    need.set(key, (need.get(key) ?? 0) + l.copies);
  }
  const boxes = Math.max(
    ...[...need].map(([k, n]) => Math.ceil(n / PER_BOX(k.split(' ')[1] as Face))),
  );
  const aside = Object.fromEntries(
    COLORS.map((color) => [
      color,
      FACES.map((face) => ({
        face,
        n: boxes * PER_BOX(face) - (need.get(`${color} ${face}`) ?? 0),
      })).filter((x) => x.n > 0),
    ]),
  ) as unknown as Packing['aside'];
  return { decks, boxes, spare, aside };
}
