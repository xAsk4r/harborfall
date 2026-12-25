/**
 * Every card of both modes: its face comes from one registry and is drawn by one component. To
 * change a face, change its row here; how a card looks is cards.css.
 */
import {
  BOONS,
  COMMODITIES,
  RESOURCES,
  type BoonId,
  type Card,
  type DevCard,
  type Track,
} from '../engine';
import { ART_IMAGES } from '../render/artManifest';
import { h } from './dom';
import { t, type Key } from './i18n';
import { icon, type IconId } from './icons';
import { sprite } from './svg';

import './cards.css';

export type CardId = Card | DevCard | BoonId;
type Art = keyof typeof ART_IMAGES;

export interface CardFace {
  readonly id: CardId;
  readonly kind: 'goods' | 'dev' | 'boon';
  readonly title: Key;
  /** What the card does; goods need no sentence. */
  readonly text: Key | null;
  /** Drawn when the painting cannot load. */
  readonly icon: IconId;
  readonly art: Art;
  /** Painted land behind a resource. */
  readonly land?: string;
  /** Class that sets the card's colours in cards.css; tracks use their own three. */
  readonly colours: Card | Track | 'charter';
  /** Reserved for Phase 4: how the card is found in a printed deck. Unset, and shown nowhere. */
  readonly physical?: { readonly code: string };
}

const LAND = {
  wood: 'tile.forest',
  brick: 'tile.hills',
  wool: 'tile.pasture',
  grain: 'tile.fields',
  ore: 'tile.mountains',
} as const;

const TRACK_OF = { fabric: 'commerce', ingot: 'council', scroll: 'academy' } as const;
const DEV: Readonly<Record<DevCard, readonly [IconId, Art, Track | 'charter']>> = {
  knight: ['swords', 'ui-track-shield', 'council'],
  road_building: ['road', 'ui-beam', 'charter'],
  year_of_plenty: ['plus', 'ui-track-sacks', 'commerce'],
  monopoly: ['cards', 'ui-track-scales', 'commerce'],
  victory_point: ['crown', 'ui-track-crown', 'council'],
};
/** One painted emblem of its own track for each special card, until each has a painting. */
const BOON_ART: Readonly<Record<BoonId, Art>> = {
  fate_weaver: 'ui-track-glass',
  scaffold: 'ui-track-gear',
  mason_guild: 'ui-track-gear',
  star_chart: 'ui-track-globe',
  canal_works: 'ui-track-globe',
  healers_hall: 'ui-track-glass',
  deep_shaft: 'ui-track-gear',
  great_codex: 'ui-track-scroll',
  paved_way: 'ui-track-globe',
  forge_master: 'ui-track-gear',
  dock_levy: 'ui-track-coins',
  grand_broker: 'ui-track-scales',
  caravan: 'ui-track-roll',
  trade_winds: 'ui-track-scales',
  harvest_claim: 'ui-track-sacks',
  guild_claim: 'ui-track-roll',
  tax_collector: 'ui-track-crown',
  royal_charter: 'ui-track-lily',
  turncoat: 'ui-track-shield',
  envoy: 'ui-track-crown',
  palace_plot: 'ui-track-lily',
  agitator: 'ui-track-shield',
  informant: 'ui-track-lily',
  rally: 'ui-track-shield',
  royal_feast: 'ui-track-crown',
};
const DECK_ICON: Readonly<Record<Track, IconId>> = {
  commerce: 'cards',
  council: 'shield',
  academy: 'gear',
};

export const CARD_FACES: readonly CardFace[] = [
  ...RESOURCES.map((id): CardFace => ({
    id,
    kind: 'goods',
    title: `res.${id}`,
    text: null,
    icon: 'cards',
    art: `icon-${id}`,
    land: LAND[id],
    colours: id,
  })),
  ...COMMODITIES.map((id): CardFace => ({
    id,
    kind: 'goods',
    title: `com.${id}`,
    text: null,
    icon: 'cards',
    art: `icon-${id}`,
    colours: TRACK_OF[id],
  })),
  ...(Object.entries(DEV) as [DevCard, (typeof DEV)[DevCard]][]).map(
    ([id, [symbol, art, colours]]): CardFace => ({
      id,
      kind: 'dev',
      title: `dev.${id}`,
      text: `devDesc.${id}`,
      icon: symbol,
      art,
      colours,
    }),
  ),
  ...BOONS.map(({ id, deck }): CardFace => ({
    id,
    kind: 'boon',
    title: `boon.${id}.name`,
    text: `boon.${id}.text`,
    icon: DECK_ICON[deck],
    art: BOON_ART[id],
    colours: deck,
  })),
];
const BY_ID = new Map(CARD_FACES.map((f) => [f.id, f]));

export function faceOf(id: CardId): CardFace {
  const f = BY_ID.get(id);
  if (!f) throw new Error(`no face for card ${id}`);
  return f;
}

export interface CardOptions {
  /** `hand`: picture and name, for a fan. `full`: the whole text, to be read. */
  readonly size: 'hand' | 'full';
  readonly count?: number;
  /** Buttons under the text of a full card. */
  readonly foot?: Node | null;
  /** Makes the card a button. */
  readonly press?: () => void;
  /** It can be read but not played now. */
  readonly off?: boolean;
  readonly used?: boolean;
  /** Accessible name; the title and text of the face when left out. */
  readonly label?: string;
  readonly attrs?: Readonly<Record<string, string>>;
  readonly style?: Readonly<Record<string, string>>;
}

export function card(id: CardId, o: CardOptions): HTMLElement {
  const f = faceOf(id);
  const title = t(f.title);
  const text = f.text === null ? '' : t(f.text);
  const symbol = icon(f.icon);
  const img = h('img', { cls: 'art', attrs: { src: ART_IMAGES[f.art], alt: '' } });
  img.addEventListener('error', () => img.replaceWith(symbol));
  const picture = h(
    'span',
    { cls: 'face', attrs: { 'aria-hidden': 'true' } },
    f.land ? sprite('core', f.land, { cls: 'land' }) : null,
    img,
  );
  const cls = [
    'card',
    o.size === 'hand' ? 'rcard' : 'full',
    `${f.kind}-card`,
    f.colours,
    o.off && 'off',
    o.used && 'used',
    o.press && !o.off && 'playable',
  ]
    .filter(Boolean)
    .join(' ');
  if (o.size === 'full')
    return h(
      'article',
      { cls, attrs: { 'data-card': id, ...o.attrs }, style: { ...o.style } },
      picture,
      h('h3', { cls: 'name', text: title }),
      h('p', { cls: 'text', text }),
      o.foot ?? null,
    );
  const label = o.label ?? (text ? `${title}: ${text}` : title);
  const kids = [
    picture,
    o.count === undefined
      ? null
      : h('b', { cls: 'count', text: String(o.count), attrs: { 'aria-hidden': 'true' } }),
    h('span', { cls: 'name', text: title, attrs: { 'aria-hidden': 'true' } }),
  ];
  const style = { ...o.style };
  if (!o.press)
    return h('div', { cls, aria: label, attrs: { role: 'img', ...o.attrs }, style }, ...kids);
  const press = o.press;
  return h(
    'button',
    {
      cls,
      aria: label,
      attrs: {
        type: 'button',
        title: text,
        ...(o.off ? { 'aria-disabled': 'true' } : {}),
        ...o.attrs,
      },
      style,
      on: { click: () => press() },
    },
    ...kids,
  );
}

/** The place where a card may still come. */
export const emptyCard = (): HTMLElement =>
  h('span', { cls: 'card full empty-card', attrs: { 'aria-hidden': 'true' } });
