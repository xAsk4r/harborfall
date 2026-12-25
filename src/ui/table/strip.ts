/** One place in the strip of players: seal, name, points, and what stands out about them. */
import type { PlayerId } from '../../engine';
import { h } from '../dom';
import { t, trackName } from '../i18n';
import { icon, type IconId } from '../icons';
import { seal, seatVars } from '../parts';
import { setNumber } from './numbers';
import type { TableKind } from './sheets';
import type { SeatView } from './view';

interface Badge {
  readonly id: IconId;
  readonly n: number;
  readonly label: string;
}

/** At most three; everything else is in the details of the player. */
export function badgesOf(s: SeatView, { expansion }: TableKind): Badge[] {
  const all: readonly (Badge | false)[] = [
    s.road.held && { id: 'bridge', n: s.road.length, label: t('hud.longest') },
    expansion
      ? s.army.strength > 0 && { id: 'sword', n: s.army.strength, label: t('table.army') }
      : s.army.held && { id: 'swords', n: s.army.strength, label: t('hud.largest') },
    s.capitals.length > 0 && {
      id: 'crown',
      n: s.capitals.length,
      label: s.capitals.map(trackName).join(t('log.sep')),
    },
    s.medals > 0 && { id: 'shield', n: s.medals, label: t('table.guard') },
  ];
  return all.filter((b): b is Badge => b !== false).slice(0, 3);
}

export interface Place {
  readonly el: HTMLButtonElement;
  readonly score: HTMLElement;
  update(s: SeatView, o: { current: boolean; picked: boolean; badges: boolean }): void;
}

export function place(id: PlayerId, kind: TableKind, press: () => void): Place {
  const name = h('b', { cls: 'who' });
  const score = h('b', { cls: 'score' });
  const badges = h('span', { cls: 'badges' });
  const el = h(
    'button',
    {
      cls: 'place',
      attrs: { type: 'button', 'data-act': `tb-seat-${id}` },
      style: seatVars(id),
      on: { click: press },
    },
    seal(id),
    name,
    badges,
    score,
  );
  let shown = '';
  return {
    el,
    score,
    update(s, o) {
      const list = badgesOf(s, kind);
      name.textContent = s.name;
      setNumber(score, s.points);
      const key = JSON.stringify([list, o.badges]);
      if (key !== shown) {
        shown = key;
        badges.replaceChildren(
          ...(o.badges ? list : []).map((b) =>
            h(
              'span',
              { cls: 'badge-s', attrs: { title: b.label } },
              icon(b.id),
              h('span', { text: String(b.n) }),
            ),
          ),
        );
        el.classList.toggle('plain', !o.badges || list.length === 0);
      }
      el.classList.toggle('current', o.current);
      el.classList.toggle('picked', o.picked);
      if (o.current) el.setAttribute('aria-current', 'true');
      else el.removeAttribute('aria-current');
      el.setAttribute(
        'aria-label',
        [s.name, t('hud.points', { n: s.points }), ...list.map((b) => `${b.label} ${b.n}`)].join(
          t('log.sep'),
        ),
      );
    },
  };
}
