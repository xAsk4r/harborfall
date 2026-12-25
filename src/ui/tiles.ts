/** The build and trade buttons: a picture, a word, and what it costs. */
import type { PlayerId } from '../engine';
import { ART_IMAGES } from '../render/artManifest';
import { GAME_SEATS } from '../render/theme';
import { COSTS, purse, whyNot, type TileId } from './actions';
import { h } from './dom';
import { fmtHand, t, type Key } from './i18n';
import { icon } from './icons';
import type { HudModel } from './model';
import { explain, guarded, price } from './parts';
import { drawing, sprite } from './svg';

/** Short words on the button; the full name of the action is its accessible name. */
export const TILE_WORDS: Readonly<Record<TileId, readonly [short: Key, full: Key]>> = {
  road: ['hud.road', 'hud.road'],
  ship: ['hud.ship', 'hud.ship'],
  settlement: ['hud.settlement', 'hud.settlement'],
  city: ['hud.city', 'hud.city'],
  buyDev: ['hud.costsDev', 'hud.buyDev'],
  'x-knights': ['x.knights', 'x.knights'],
  'x-rampart': ['x.rampart', 'x.rampart'],
  moveShip: ['hud.moveShip', 'hud.moveShip'],
  trade: ['hud.trade', 'hud.trade'],
};

const WALL =
  '<path d="M5 40V13h8v6h7v-6h8v6h7v-6h8v6h7v-6h6v27z"/><path class="line" d="M5 26h51M5 33h51M14 26v7M26 26v7M38 26v7M50 26v7M20 33v7M32 33v7M44 33v7"/>';
const picture = (id: 'ui-crates'): HTMLElement =>
  h('img', { cls: 'pic', attrs: { src: ART_IMAGES[id], alt: '' } });
/** A road beam in the player's colour, the shape the board draws. */
const BEAM =
  '<path class="beam-ink" d="M8 34 52 12"/><path class="beam" d="M8 34 52 12"/><path class="beam-hi" d="M9.5 30.5 50 10.4"/>';

/** A painted piece; the two extra seats of a table have a sheet of their own. */
const piece = (atlas: 'core' | 'expansion' | 'sea', id: string, seat: number): SVGElement =>
  sprite(seat < GAME_SEATS ? atlas : 'guests', id, { cls: 'pic' });

export function pictureOf(id: TileId, seat: PlayerId): Node[] {
  switch (id) {
    case 'road':
      return [drawing('pic', '0 0 60 44', BEAM)];
    case 'ship':
      return [piece('sea', `ship.${seat}`, seat)];
    case 'moveShip':
      return [piece('sea', `ship.${seat}`, seat), icon('move')];
    case 'settlement':
    case 'city':
      return [piece('core', `${id}.${seat}`, seat)];
    case 'x-knights':
      return [piece('expansion', `knight.${seat}.1`, seat)];
    case 'x-rampart':
      return [drawing('pic wall', '0 0 60 44', WALL)];
    case 'buyDev':
      return [icon('cards')];
    case 'trade':
      return [picture('ui-crates')];
  }
}

export interface Tile {
  readonly id: TileId;
  readonly el: HTMLButtonElement;
  update(m: HudModel): void;
}

export function buildTile(
  id: TileId,
  seat: PlayerId,
  press: () => void,
  say: (why: string) => void,
): Tile {
  const [short, full] = TILE_WORDS[id];
  const cost = COSTS[id];
  const bill = h('span', { cls: 'bill' });
  const mode = id === 'road' || id === 'ship' || id === 'settlement' || id === 'city' ? id : null;
  const el = h(
    'button',
    {
      cls: 'btn build-tile',
      aria: t(full),
      attrs: { type: 'button', 'data-act': id },
      on: { click: guarded(press, say) },
    },
    h('span', { cls: 'pic-box', attrs: { 'aria-hidden': 'true' } }, ...pictureOf(id, seat)),
    h('span', { cls: 'label', text: t(short) }),
    bill,
  );
  let billed = '';
  return {
    id,
    el,
    update(m) {
      const why = whyNot(m, id);
      explain(el, why);
      if (mode) el.setAttribute('aria-pressed', String(m.mode === mode));
      if (!cost) return;
      el.setAttribute('aria-description', [fmtHand(cost), why].filter(Boolean).join('. '));
      const have = purse(m);
      const key = JSON.stringify(have);
      if (key === billed) return;
      billed = key;
      bill.replaceChildren(price(cost, have));
    },
  };
}
