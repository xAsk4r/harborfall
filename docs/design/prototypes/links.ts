// The one home of everything about real cards: which ordinary card stands for which card of the
// game, what the device does when it is played, and what the players do by hand. Phase 4 moves this
// file to src/ui/table/links.ts as it is; the notebook, "before you play" and card-links.md read it.
import type { BoonId, Card, DevCard, Track } from '../../../src/engine';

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
  readonly note?: string;
}
/** What playing the card touches: the map, only the hands, this turn's dice or prices, or points. */
export type Touches = 'map' | 'hands' | 'turn' | 'points';
export interface CardEntry {
  readonly links: readonly Link[];
  /** Five or six players hold more development cards; these come from a second box. */
  readonly more?: readonly Link[];
  readonly touches: Touches;
  readonly device: string;
  readonly people: string;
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
  fate_weaver: {
    links: [ok('2')],
    touches: 'turn',
    device: 'قبل الرمي: يُدخل صاحب الدور قيمتي النردين، والجهاز يرمي نرد الطالع ويوزّع',
    people: 'يأخذون ما تعرضه نافذة التوزيع',
  },
  mason_guild: {
    links: [ok('1', 1)],
    touches: 'map',
    device: 'يضع سورًا مجانيًا تحت مدينة يختارها اللاعب',
    people: 'لا شيء',
  },
  star_chart: {
    links: [ok('reverse')],
    touches: 'map',
    device: 'يبدّل رقمَي أرضين يختارهما اللاعب، ولا يقبل 2 و6 و8 و12',
    people: 'لا شيء',
  },
  deep_shaft: {
    links: [ok('9')],
    touches: 'hands',
    device: 'يحسب من الخريطة عدد الحديد المستحق',
    people: 'يأخذ اللاعب العدد من البنك',
  },
  canal_works: {
    links: [ok('3')],
    touches: 'hands',
    device: 'يحسب من الخريطة عدد القمح المستحق',
    people: 'يأخذ اللاعب العدد من البنك',
  },
  paved_way: {
    links: [ok('+2')],
    touches: 'map',
    device: 'يفتح وضع طريقين مجانيين، ومع الجزر طريق أو سفينة',
    people: 'لا شيء',
  },
  healers_hall: {
    links: [ok('5')],
    touches: 'map',
    device: 'يرقّي مستوطنة يختارها اللاعب إلى مدينة',
    people: 'يدفع اللاعب 2 حديد و1 قمح',
  },
  scaffold: {
    links: [ok('skip')],
    touches: 'turn',
    device: 'يخفّض سعر التحسين التالي سلعة واحدة ويعرض السعر الجديد',
    people: 'يدفع اللاعب السعر المعروض',
  },
  great_codex: {
    links: [ok('0', 1)],
    touches: 'points',
    device: 'يزيد نقطة لمن سحبها',
    people: 'تبقى مكشوفة أمام صاحبها',
  },
  forge_master: {
    links: [ok('4')],
    touches: 'map',
    device: 'يرقّي فارسًا أو فارسين مجانًا',
    people: 'لا شيء',
  },
  // ---------- blue: council ----------
  royal_feast: {
    links: [ok('+2')],
    touches: 'hands',
    device: 'يسمّي من نقاطهم أكثر من نقاط صاحب البطاقة',
    people: 'كل واحد منهم يعطيه بطاقتين يختارهما بنفسه',
  },
  rally: {
    links: [ok('6')],
    touches: 'map',
    device: 'يفعّل كل فرسان اللاعب',
    people: 'لا شيء',
  },
  informant: {
    links: [
      ok('skip'),
      {
        face: 'skip',
        copies: 1,
        status: 'review',
        instead: '9',
        note: 'علبة أونو المعتادة فيها ورقتا منع زرقاوان فقط، ويمكن أن تحل ورقة 9 زرقاء محل الثالثة',
      },
    ],
    touches: 'hands',
    device: 'لا شيء',
    people: 'ينظر اللاعب في بطاقات خصم الخارقة ويأخذ واحدة',
  },
  agitator: {
    links: [ok('8')],
    touches: 'hands',
    device: 'يسمّي من نقاطهم مثل نقاط صاحب البطاقة أو أكثر',
    people: 'كل واحد منهم يرمي نصف بطاقاته، والكسر لصالحه',
  },
  envoy: {
    links: [ok('5')],
    touches: 'map',
    device: 'يزيل طريقًا مفتوحًا، وإن كان للاعب نفسه يعيد بناءه مجانًا',
    people: 'لا شيء',
  },
  turncoat: {
    links: [ok('reverse')],
    touches: 'map',
    device: 'يزيل فارسًا يختاره الخصم، ثم يضع اللاعب فارسًا مثله',
    people: 'لا شيء',
  },
  royal_charter: {
    links: [ok('0', 1)],
    touches: 'points',
    device: 'يزيد نقطة لمن سحبها',
    people: 'تبقى مكشوفة أمام صاحبها',
  },
  tax_collector: {
    links: [ok('3')],
    touches: 'map',
    device: 'ينقل اللص (أو القرصان في البحر) ويسمّي أصحاب البناء حوله، ولا يعمل قبل أول غزوة',
    people: 'يسحب اللاعب بطاقة عشوائية من كل واحد منهم',
  },
  palace_plot: {
    links: [ok('4')],
    touches: 'map',
    device: 'يزيح فارس خصم بجانب طريق اللاعب، وصاحبه يختار مكانه الجديد',
    people: 'لا شيء',
  },
  // ---------- yellow: commerce ----------
  guild_claim: {
    links: [ok('1')],
    touches: 'hands',
    device: 'لا شيء',
    people: 'يسمّي اللاعب سلعة، ويعطيه كل خصم واحدة منها إن وُجدت',
  },
  trade_winds: {
    links: [ok('2')],
    touches: 'turn',
    device: 'يعرض سعر النوع المختار 2:1 حتى نهاية الدور',
    people: 'يبادل اللاعب مع البنك بهذا السعر',
  },
  grand_broker: {
    links: [ok('+2')],
    touches: 'hands',
    device: 'يسمّي من نقاطهم أكثر من نقاط صاحب البطاقة',
    people: 'يختار واحدًا منهم وينظر في يده ويأخذ بطاقتين',
  },
  dock_levy: {
    links: [ok('reverse')],
    touches: 'hands',
    device: 'لا شيء',
    people: 'يعرض موردًا على كل خصم، ومن عنده سلعة يعطيه واحدة بدلًا منه',
  },
  caravan: {
    links: [review('3'), review('5'), review('6')],
    touches: 'map',
    device: 'ينقل القافلة إلى أرض بجانب بناء اللاعب، ويحسب نقطتها وسعرها 2:1',
    people: 'لا شيء',
  },
  harvest_claim: {
    links: [review('4'), review('7')],
    touches: 'hands',
    device: 'لا شيء',
    people: 'يسمّي اللاعب موردًا، ويعطيه كل خصم اثنين منه أو ما عنده',
  },
};

/** The development cards of the base game: red. */
export const DEV_CARDS: Readonly<Record<DevCard, CardEntry>> = {
  knight: {
    links: (['1', '2', '3', '4', '5', '6', '7'] as const).map((f) => review(f)),
    more: (['1', '2', '3'] as const).map((f) => review(f)),
    touches: 'map',
    device: 'ينقل اللص ويسمّي أصحاب البناء حوله، ويعدّ الحراس لأكبر جيش',
    people: 'يسحب اللاعب بطاقة عشوائية من واحد منهم',
  },
  victory_point: {
    links: [review('8'), review('9'), review('0', 1)],
    touches: 'points',
    device: 'لا يزيد النقطة إلا حين يكشفها صاحبها ويضغط «كشفت معلمًا»',
    people: 'تبقى سرية في اليد حتى الفوز',
  },
  road_building: {
    links: [review('skip')],
    more: [review('skip', 1)],
    touches: 'map',
    device: 'يفتح وضع طريقين مجانيين، ومع الجزر طريق أو سفينة',
    people: 'لا شيء',
  },
  year_of_plenty: {
    links: [review('reverse')],
    more: [review('reverse', 1)],
    touches: 'hands',
    device: 'لا شيء',
    people: 'يأخذ اللاعب أي موردين من البنك',
  },
  monopoly: {
    links: [review('+2')],
    more: [review('+2', 1)],
    touches: 'hands',
    device: 'لا شيء',
    people: 'يسمّي اللاعب موردًا، ويعطيه الجميع كل ما عندهم منه',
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
const COMMODITY: readonly Card[] = ['fabric', 'ingot', 'scroll'];
export const isCommodityCard = (c: Card): boolean => COMMODITY.includes(c);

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

/** The bank of the printed rules: 19 of each resource, 24 for five or six; 12 or 18 commodities. */
export const supply = (c: Card, players: number): number =>
  isCommodityCard(c) ? (players > 4 ? 18 : 12) : players > 4 ? 24 : 19;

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
  return (Object.keys(BOON_CARDS) as BoonId[]).flatMap((id) =>
    BOON_CARDS[id].links.map((l) => ({ ...l, color: colorOf(id) })),
  );
}
const GREEN: readonly BoonId[] = [
  'fate_weaver',
  'mason_guild',
  'star_chart',
  'deep_shaft',
  'canal_works',
  'paved_way',
  'healers_hall',
  'scaffold',
  'great_codex',
  'forge_master',
];
const YELLOW: readonly BoonId[] = [
  'guild_claim',
  'trade_winds',
  'grand_broker',
  'dock_levy',
  'caravan',
  'harvest_claim',
];
export const colorOf = (id: BoonId): CardColor =>
  GREEN.includes(id) ? 'green' : YELLOW.includes(id) ? 'yellow' : 'blue';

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
  const inPlay = (c: Card) => game === 'expansion' || !isCommodityCard(c);
  const perDeck = (c: Card) => PLAYING[c].length * 4;
  const decks = Math.max(
    ...cards.filter(inPlay).map((c) => Math.ceil(supply(c, players) / perDeck(c))),
  );
  const spare = Object.fromEntries(
    cards.map((c) => [c, decks * perDeck(c) - (inPlay(c) ? supply(c, players) : 0)]),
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
