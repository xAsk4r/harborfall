/** The closing screen: only what players entered, because the device never saw the pieces. */
import { DEFAULT_THEME } from '../../render/theme';
import { confetti } from '../confetti';
import { standings } from '../dialogs';
import { button, h } from '../dom';
import { t } from '../i18n';
import { Modal } from '../modal';
import { levels } from '../parts';
import { TRACKS, standings as places, type Table } from './model';

export function closingDialog(
  now: Table,
  on: { back(): void; fresh(): void; menu(): void },
): Modal {
  const winner = now.closing?.winner ?? null;
  const name = winner === null ? '' : (now.seats[winner]?.name ?? '');
  // the winner reads it first, also from across the table
  const far = now.around === true && winner !== null && winner % 2 === 1;
  const modal = new Modal(winner === null ? t('victory.other') : t('victory.title', { name }), {
    cls: `wide victory${far ? ' flip' : ''}`,
  });
  modal.body.append(
    h('p', { cls: 'hint', text: t('victory.turns', { n: now.turn }) }),
    standings(
      places(now).map(({ seat, place }) => {
        const s = now.seats[seat];
        return {
          seat,
          place,
          name: s?.name ?? '',
          points: s?.vp ?? 0,
          extra:
            now.mode === 'expansion' && s
              ? h('span', { cls: 'all-levels' }, ...TRACKS.map((k) => levels(s.levels[k], k)))
              : null,
        };
      }),
    ),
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
