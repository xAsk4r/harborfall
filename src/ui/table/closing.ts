/** The closing screen, from the points on the map and those the players added. */
import { DEFAULT_THEME } from '../../render/theme';
import { confetti } from '../confetti';
import { rollChart, standings } from '../dialogs';
import { button, h } from '../dom';
import { t } from '../i18n';
import { Modal } from '../modal';
import type { SeatView, TableModel } from './view';

/** Where the points come from: what lies on the map, then the cards the player declared. */
const tally = (s: SeatView): HTMLElement =>
  h(
    'ul',
    { cls: 'tally' },
    ...[
      ...s.score.map(
        (p) => [t(p.key === 'cards' ? 'table.medals' : `score.${p.key}`), p.points] as const,
      ),
      ...(s.added > 0 ? [[t('table.added'), s.added] as const] : []),
    ].map(([label, n]) => h('li', {}, h('b', { text: String(n) }), h('small', { text: label }))),
  );

export function closingDialog(
  m: TableModel,
  winner: number | null,
  /** How often each total from 2 to 12 was thrown. */
  rolls: readonly number[],
  far: boolean,
  on: { back(): void; fresh(): void; menu(): void },
): Modal {
  const name = winner === null ? '' : (m.seats[winner]?.name ?? '');
  const modal = new Modal(winner === null ? t('victory.other') : t('victory.title', { name }), {
    cls: `wide victory${far ? ' flip' : ''}`,
  });
  const above = (s: (typeof m.seats)[number]) =>
    m.seats.filter(
      (o) => o.id !== s.id && (o.id === winner || (s.id !== winner && o.points > s.points)),
    );
  modal.body.append(
    h('p', { cls: 'hint', text: t('victory.turns', { n: m.turn }) }),
    standings(
      m.seats.map((s) => ({
        seat: s.id,
        place: 1 + above(s).length,
        name: s.name,
        points: s.points,
        extra: tally(s),
      })),
    ),
    ...(rolls.some((n) => n > 0) ? [h('h3', { text: t('victory.rolls') }), rollChart(rolls)] : []),
  );
  const seat = winner === null ? undefined : DEFAULT_THEME.players[winner];
  if (seat) confetti(modal.el, [seat.color, seat.light], 150);
  modal.footer.append(
    button(t('table.newGame'), on.fresh, 'btn primary', { attrs: { 'data-act': 'tb-again' } }),
    button(t('choice.back'), on.back, 'btn', { attrs: { 'data-act': 'tb-resume' } }),
    button(t('victory.menu'), on.menu, 'btn', { attrs: { 'data-act': 'tb-menu' } }),
  );
  return modal;
}
