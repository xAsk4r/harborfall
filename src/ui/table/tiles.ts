/** The action tiles of a table: a picture, a word and the real cards it costs. */
import type { PlayerId } from '../../engine';
import { COSTS } from '../actions';
import { h } from '../dom';
import { t } from '../i18n';
import { icon } from '../icons';
import { explain, guarded, price } from '../parts';
import { TILE_WORDS, pictureOf } from '../tiles';
import type { TableTileId, TileView } from './view';

const nameOf = (id: TableTileId): string =>
  id === 'develop' || id === 'undo' ? t(`table.${id}`) : t(TILE_WORDS[id][0]);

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
  const plain = id === 'develop' || id === 'undo';
  const cost = plain ? undefined : COSTS[id];
  const box = h('span', { cls: 'pic-box', attrs: { 'aria-hidden': 'true' } });
  if (plain) box.append(icon(id === 'develop' ? 'crown' : 'undo'));
  const el = h(
    'button',
    {
      cls: `btn build-tile${plain || !cost ? ' free' : ''}`,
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
      if (!plain && seat !== drawn) box.replaceChildren(...pictureOf(id, seat));
      drawn = seat;
      explain(el, v.why);
      el.classList.toggle('on', v.on);
      if (id !== 'undo') el.setAttribute('aria-pressed', String(v.on));
    },
  };
}
