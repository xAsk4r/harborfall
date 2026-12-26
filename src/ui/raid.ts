/** The raiders' attack, and the first explanation of the cities and knights game. */
import type { PlayerId } from '../engine';
import { ART_IMAGES } from '../render/artManifest';
import { sound } from '../render/sound';
import { cues } from './cues';
import { button, h } from './dom';
import { playerName, t } from './i18n';
import { icon, type IconId } from './icons';
import { Modal } from './modal';
import { MS } from './motion';
import { seal } from './parts';

import './raid.css';

export interface RaidView {
  readonly strength: number;
  readonly defense: number;
  readonly defended: boolean;
  readonly pillaged: readonly PlayerId[];
  readonly guardians: readonly PlayerId[];
}

const force = (side: 'foe' | 'ours', id: IconId, label: string, n: number): HTMLElement =>
  h(
    'div',
    { cls: `force ${side}` },
    icon(id),
    h('b', { text: String(n) }),
    h('span', { text: label }),
  );

/** How a table tells it: its own names, and turned to whoever threw. */
export interface RaidTelling {
  readonly name: (p: PlayerId) => string;
  readonly flip: boolean;
  /** They lose a city, and still have to say which one. */
  readonly choosing: readonly PlayerId[];
}

/** Who paid for the raid, or who is thanked for it. */
function outcome(r: RaidView, tell?: RaidTelling): HTMLElement {
  const choosing = tell?.choosing ?? [];
  const who = r.defended ? r.guardians : [...r.pillaged, ...choosing];
  const names = who.map(tell?.name ?? playerName).join(t('log.sep'));
  const text =
    choosing.length > 0
      ? t('raid.choosing', { names })
      : r.defended
        ? who.length === 1
          ? t('raid.guardian', { name: names })
          : who.length > 1
            ? t('raid.guardians', { names })
            : ''
        : who.length > 0
          ? t('raid.pillaged', { names })
          : t('raid.noneLost');
  const el = h('p', { cls: 'raid-detail' }, ...who.map(seal), h('span', { text }));
  el.hidden = text === '';
  return el;
}

/**
 * The attack as one scene: the longship, both strengths, the result. Resolves on skip, or by itself
 * after `ms`, so games without a person never wait.
 */
export function raidOverlay(r: RaidView, ms: number, tell?: RaidTelling): Promise<void> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => modal.close(), ms);
    // short runs (fast or skip settings) show the result at once instead of animating
    const quick = ms < 3000;
    let told = false;
    const tellEnd = (): void => {
      if (told) return;
      told = true;
      sound.play(r.defended ? 'raidWon' : 'raidLost');
    };
    // the horn with the ship, steel when the forces meet, then what came of it
    const heard = cues(
      quick
        ? [[0, tellEnd]]
        : [
            [0, () => sound.play('raid')],
            [MS.raidForces, () => sound.play('clash')],
            [MS.raidResult, tellEnd],
          ],
    );
    const modal = new Modal(t('raid.title'), {
      closable: true,
      cls: `raid${quick ? ' quick' : ''}${tell?.flip ? ' flip' : ''}`,
      onClose: () => {
        window.clearTimeout(timer);
        heard.stop();
        // whoever skips the scene still hears how it ended
        tellEnd();
        resolve();
      },
    });
    modal.el.id = 'raid';
    modal.el.querySelector('.modal')?.setAttribute('role', 'alertdialog');
    const all = r.strength + r.defense;
    modal.body.append(
      h(
        'div',
        { cls: 'raid-sea', attrs: { 'aria-hidden': 'true' } },
        h('img', { cls: 'coast', attrs: { src: ART_IMAGES['track-scene'], alt: '' } }),
        h('img', { cls: 'attacker', attrs: { src: ART_IMAGES['longship'], alt: '' } }),
      ),
      h(
        'div',
        { cls: 'forces' },
        force('foe', 'swords', t('raid.strength'), r.strength),
        h('i', {
          cls: 'scale',
          style: { '--part': `${all === 0 ? 50 : (r.defense / all) * 100}%` },
        }),
        force('ours', 'shield', t('raid.defense'), r.defense),
      ),
      h(
        'p',
        { cls: `raid-result ${r.defended ? 'won' : 'lost'}`, attrs: { role: 'status' } },
        icon(r.defended ? 'shield' : 'swords'),
        h('span', { text: t(r.defended ? 'raid.won' : 'raid.lost') }),
      ),
      outcome(r, tell),
    );
    modal.footer.append(
      button(t('raid.go'), () => modal.close(), 'btn primary', {
        attrs: { 'data-act': 'raid-skip' },
      }),
    );
    modal.show();
  });
}

const LESSONS: readonly (readonly [
  IconId,
  'xtut.ship' | 'xtut.gates' | 'xtut.cities' | 'xtut.knights',
])[] = [
  ['ship', 'xtut.ship'],
  ['boon', 'xtut.gates'],
  ['hammer', 'xtut.cities'],
  ['shield', 'xtut.knights'],
];

/** Short intro to the expansion, shown before the first expansion game and from the menu. */
export function expansionTutorial(
  m: { readonly target: number; readonly sea: boolean },
  onDone: () => void,
): Modal {
  const modal = new Modal(t('xtut.title'), { cls: 'xtut' });
  modal.el.id = 'xtut';
  const row = (id: IconId, text: string) => h('li', {}, icon(id), h('span', { text }));
  modal.body.append(
    h(
      'ul',
      { cls: 'lessons' },
      ...LESSONS.map(([id, key]) => row(id, t(key))),
      m.sea ? row('anchor', t('xtut.sea')) : null,
      row('crown', t('xtut.win', { n: m.target })),
    ),
  );
  modal.footer.append(
    button(
      t('xtut.ok'),
      () => {
        modal.close();
        onDone();
      },
      'btn primary',
      { attrs: { 'data-act': 'xtut-ok' } },
    ),
  );
  return modal.show();
}
