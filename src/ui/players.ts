/** One opponent of the bot game: who, how many points, and what everyone may see of their things. */
import { DEFAULT_THEME } from '../render/theme';
import { h } from './dom';
import { playerName, t } from './i18n';
import { icon, type IconId } from './icons';
import type { PlayerPanel } from './model';
import { levels, seal, seatVars, setLevels, stat } from './parts';

export interface PlayerChip {
  readonly el: HTMLElement;
  update(p: PlayerPanel, sea: boolean): void;
}

/** The two awards worth points, as small brass medals beside the name. */
export function awards(p: PlayerPanel, sea: boolean): HTMLElement[] {
  const medal = (id: IconId, label: string) =>
    h('span', { cls: 'award', attrs: { title: label } }, icon(id));
  return [
    ...(p.longestRoad ? [medal('road', t(sea ? 'hud.longestRoute' : 'hud.longest'))] : []),
    ...(p.largestArmy ? [medal('swords', t('hud.largest'))] : []),
  ];
}

/** Everything the chip draws, in words. */
function spoken(p: PlayerPanel, sea: boolean): string {
  const facts = [
    t('hud.playerAria', {
      name: playerName(p.id),
      points: t('hud.points', { n: p.vp }),
      cards: t('hud.cards', { n: p.cards }),
      dev: t('hud.devCount', { n: p.devCards }),
      knights: t('hud.knights', { n: p.knights }),
    }),
    ...(p.x
      ? [
          t('x.oppStrength', { n: p.x.strength }),
          t('x.oppLevels', { c: p.x.levels[0], p: p.x.levels[1], a: p.x.levels[2] }),
          t('x.oppBoons', { n: p.x.boons }),
        ]
      : []),
    ...(p.islands ? [t('hud.islands', { n: p.islands })] : []),
    ...(p.longestRoad ? [t(sea ? 'hud.longestRoute' : 'hud.longest')] : []),
    ...(p.largestArmy ? [t('hud.largest')] : []),
  ];
  return facts.join('. ');
}

export function playerChip(first: PlayerPanel): PlayerChip {
  const vp = h('b', { cls: 'vp' });
  const medals = h('span', { cls: 'medals' });
  const stats = h('span', { cls: 'stats' });
  const TRACKS = Object.keys(DEFAULT_THEME.tracks) as (keyof typeof DEFAULT_THEME.tracks)[];
  const tracks = TRACKS.map((k) => levels(0, k));
  const el = h(
    'section',
    {
      cls: 'player panel',
      attrs: { 'data-seat': String(first.id), role: 'group', tabindex: '0' },
      style: seatVars(first.id),
    },
    seal(first.id),
    h('b', { cls: 'who', attrs: { 'aria-hidden': 'true' } }, playerName(first.id), medals),
    vp,
    stats,
    first.x ? h('span', { cls: 'mini', attrs: { 'aria-hidden': 'true' } }, ...tracks) : null,
  );
  vp.setAttribute('aria-hidden', 'true');
  stats.setAttribute('aria-hidden', 'true');
  return {
    el,
    update(p, sea) {
      el.classList.toggle('active', p.active);
      el.setAttribute('aria-label', spoken(p, sea));
      vp.textContent = String(p.vp);
      medals.replaceChildren(...awards(p, sea));
      stats.replaceChildren(
        stat('cards', p.cards, t('hud.cards', { n: p.cards })),
        p.x
          ? stat('boon', p.x.boons, t('x.oppBoons', { n: p.x.boons }))
          : stat('boon', p.devCards, t('hud.devCount', { n: p.devCards })),
        p.x
          ? stat('shield', p.x.strength, t('x.oppStrength', { n: p.x.strength }))
          : stat('swords', p.knights, t('hud.knights', { n: p.knights })),
        ...(p.islands
          ? [stat('island', `+${p.islands}`, t('hud.islands', { n: p.islands }), 'isl')]
          : []),
      );
      p.x?.levels.forEach((n, i) => setLevels(tracks[i] as HTMLElement, n));
    },
  };
}
