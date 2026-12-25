/** Words of table mode that the menu needs too. */
import { PLAYER_IDS } from '../../engine';
import { guideDialog } from '../dialogs';
import { t } from '../i18n';
import type { Modal } from '../modal';
import type { TableMode } from './model';

/** The name of a seat until its player types one. */
export const seatName = (i: number): string =>
  i < PLAYER_IDS.length
    ? t(`player.${PLAYER_IDS[i] as 0}`)
    : t(`table.player${i}` as 'table.player4');

/** The pages that explain table mode. */
export const tableGuide = (mode: TableMode, onDone: () => void = () => undefined): Modal =>
  guideDialog(
    t('table.title'),
    [
      t('table.intro'),
      t('guide.table.turn'),
      t(mode === 'expansion' ? 'guide.table.levels' : 'guide.table.cards'),
      t('guide.table.end'),
    ],
    onDone,
  );
