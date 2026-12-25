/** The action tiles of a table: a picture, a word and the real cards it costs. */
import type { PlayerId } from '../../engine';
import { COSTS } from '../actions';
import { h } from '../dom';
import { t } from '../i18n';
import { icon } from '../icons';
import { explain, guarded, price } from '../parts';
import { TILE_WORDS, pictureOf } from '../tiles';
import type { TableTileId, TileView } from './view';

/** Tiles that build nothing: a sign instead of a piece. */
const SIGNS = { develop: 'crown', card: 'cards', undo: 'undo' } as const;
const isPlain = (id: TableTileId): id is keyof typeof SIGNS => id in SIGNS;
const nameOf = (id: TableTileId): string => t(isPlain(id) ? `table.${id}` : TILE_WORDS[id][0]);

export interface TableTile {
  readonly id: TableTileId;
  readonly el: HTMLButtonElement;
  update(v: TileView, seat: PlayerId): void;
}

export function tableTile(
  id: TableTileId,
  press: () => void,
  say: (why: string) => void,
): TableTile {
  const cost = isPlain(id) ? undefined : COSTS[id];
  const box = h('span', { cls: 'pic-box', attrs: { 'aria-hidden': 'true' } });
  if (isPlain(id)) box.append(icon(SIGNS[id]));
  const el = h(
    'button',
    {
      cls: `btn build-tile${cost ? '' : ' free'}`,
      aria: nameOf(id),
      attrs: { type: 'button', 'data-act': `tb-${id}` },
      on: { click: guarded(press, say) },
    },
    box,
    h('span', { cls: 'label', text: nameOf(id) }),
    cost ? h('span', { cls: 'bill' }, price(cost)) : null,
  );
  let drawn = -1;
  return {
    id,
    el,
    update(v, seat) {
      if (!isPlain(id) && seat !== drawn) box.replaceChildren(...pictureOf(id, seat));
      drawn = seat;
      explain(el, v.why);
      el.classList.toggle('on', v.on);
      if (id !== 'undo') el.setAttribute('aria-pressed', String(v.on));
    },
  };
}
