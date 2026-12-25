/**
 * The cards of one player. In the base game the development cards are secret, so a cover asks to hand
 * the device over first; the special cards of cities and knights lie open to everyone.
 */
import type { BoonId, Track } from '../../engine';
import { card, emptyCard } from '../cards';
import { button, h, keyed } from '../dom';
import { t, trackName } from '../i18n';
import { Modal } from '../modal';
import { sound } from '../../render/sound';
import { curve, motionMs } from '../motion';
import { letGo, turnOver } from '../paper';
import { explain, goods, goodsOf, guarded, seal, seatVars } from '../parts';
import {
  BOON_LIMIT,
  TRACKS,
  buyDev,
  canBuyDev,
  canDropBoon,
  canPlayDev,
  drawBoon,
  dropBoon,
  toggleDev,
  type Seat,
  type Table,
} from './model';

export interface CardsHost {
  table(): Table;
  set(next: Table): void;
  /** Says why a button does nothing now. */
  say(why: string): void;
  /** The player declares the win; the screen asks first. */
  win(seat: number): void;
  onClose(): void;
}
export interface CardsDialog {
  readonly modal: Modal;
  update(): void;
}

const act = (name: string) => ({ attrs: { type: 'button', 'data-act': name } });

/** `Card, Card, Knight` as keys that stay the same when a card before them leaves. */
function keysOf(ids: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return ids.map((id) => {
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    return `${id}-${n}`;
  });
}

export function cardsDialog(seat: number, on: CardsHost): CardsDialog {
  const now = on.table();
  const secret = now.mode === 'base';
  const of = () => on.table().seats[seat] as Seat;
  const modal = new Modal(of().name, {
    closable: true,
    lead: seal(seat),
    cls: `tb-cards${secret ? '' : ' boons'}${now.around && seat % 2 === 1 ? ' flip' : ''}`,
    style: seatVars(seat),
    onClose: () => on.onClose(),
  });
  const grid = h('div', { cls: 'card-grid' });
  const press = (cls: string, name: string, run: () => void) =>
    h('button', { cls, ...act(name), on: { click: guarded(run, (why) => on.say(why)) } });

  const footer = () => {
    modal.footer.replaceChildren(
      button(t('dlg.close'), () => modal.close(), 'btn primary', {
        attrs: { 'data-act': 'tb-close' },
      }),
    );
    // only the player on turn can reach the points to win
    if (on.table().current === seat)
      modal.footer.append(
        button(t('table.win'), () => on.win(seat), 'btn', { attrs: { 'data-act': 'tb-win' } }),
      );
  };

  // ---------- special cards ----------
  const title = h('span', { text: t('table.boons') });
  const held = h('small');
  const over = h('p', { cls: 'error', text: t('table.tooMany'), attrs: { role: 'alert' } });
  const draws = TRACKS.map((k: Track) => {
    const b = press(`btn small ${k}`, `tb-draw-${k}`, () => on.set(drawBoon(on.table(), seat, k)));
    b.append(goods(goodsOf(k)), h('span', { text: t('table.draw', { track: trackName(k) }) }));
    return b;
  });
  /** Card elements on show; what joins them later was drawn just now, and turns over. */
  const known = new Set<Element>();
  /** Changes the cards and shows it: a new one turns over, one that leaves rises out of its place. */
  const shift = (show: () => void) => {
    const first = known.size === 0;
    const before = [...grid.children].map((el) => ({ el, go: letGo(el as HTMLElement) }));
    show();
    for (const { el, go } of before)
      if (!el.isConnected && !el.classList.contains('empty-card')) go();
    for (const el of grid.children) {
      if (!first && !known.has(el) && el.matches('[data-card]')) {
        sound.play('card');
        turnOver(el as HTMLElement);
      }
      known.add(el);
    }
    // an empty hand is known too
    known.add(grid);
  };
  const showBoons = () => {
    const { boons } = of();
    held.textContent = t('x.boonCount', { n: boons.length, max: BOON_LIMIT });
    over.hidden = boons.length <= BOON_LIMIT;
    const keys = keysOf(boons);
    /** No `id` marks an empty place: the hand always shows how much still fits. */
    const cells: { readonly key: string; readonly id?: BoonId }[] = [
      ...boons.map((id, i) => ({ id, key: keys[i] as string })),
      ...Array.from({ length: Math.max(0, BOON_LIMIT - boons.length) }, (_, i) => ({
        key: `empty-${i}`,
      })),
    ];
    keyed(
      grid,
      cells,
      (x) => x.key,
      (x) => {
        if (x.id === undefined) return emptyCard();
        const drop = press('btn small', 'tb-drop', () => {
          // its place may have changed since the card was drawn
          const at = keysOf(of().boons).indexOf(x.key);
          if (at >= 0) on.set(dropBoon(on.table(), seat, at));
        });
        drop.textContent = t('table.drop');
        return card(x.id, { size: 'full', foot: drop });
      },
      (el) => {
        const drop = el.querySelector<HTMLElement>('[data-act="tb-drop"]');
        if (drop) explain(drop, canDropBoon(on.table(), seat) ? null : t('table.notYourTurn'));
      },
    );
    TRACKS.forEach((k, i) =>
      explain(
        draws[i] as HTMLElement,
        boons.length >= BOON_LIMIT
          ? t('x.boonFull', { max: BOON_LIMIT })
          : on.table().boonDecks[k].length === 0
            ? t('table.deckEmpty')
            : null,
      ),
    );
  };

  // ---------- development cards ----------
  const buy = press('btn', 'tb-buy', () => on.set(buyDev(on.table(), seat)));
  const showDevs = () => {
    const table = on.table();
    const { dev } = of();
    buy.textContent = t('table.buy', { n: table.devDeck.length });
    explain(
      buy,
      canBuyDev(table, seat)
        ? null
        : t(table.devDeck.length === 0 ? 'table.deckEmpty' : 'table.devRules'),
    );
    keyed(
      grid,
      dev.map((d, i) => ({ d, i })),
      ({ i, d }) => `${i}-${d.card}`,
      ({ d, i }) =>
        card(d.card, {
          size: 'full',
          foot:
            d.card === 'victory_point'
              ? null
              : press('btn small', 'tb-use', () => on.set(toggleDev(on.table(), seat, i))),
        }),
      (el, { d, i }) => {
        // the real card goes to the table; here only its picture leaves
        const go = known.has(el) && d.used && !el.classList.contains('used') ? letGo(el) : null;
        el.classList.toggle('used', d.used);
        go?.();
        const use = el.querySelector<HTMLElement>('[data-act="tb-use"]');
        if (!use) return;
        use.textContent = t(d.used ? 'table.undo' : 'table.use');
        const can = d.used ? d.played === table.turn : canPlayDev(table, seat, i);
        explain(use, can ? null : t('hud.devUnplayable'));
      },
    );
  };

  const update = () => {
    if (grid.isConnected || !secret) shift(secret ? showDevs : showBoons);
  };
  const panel = modal.el.querySelector<HTMLElement>('.modal') as HTMLElement;
  const reveal = () => {
    panel.classList.toggle('secret', secret);
    modal.body.replaceChildren(
      ...(secret
        ? [h('p', { cls: 'hint', text: t('table.devRules') }), buy, grid]
        : [
            h('h3', { cls: 'held' }, title, held),
            over,
            grid,
            h('div', { cls: 'draws' }, ...draws),
          ]),
    );
    footer();
    update();
  };
  if (secret)
    modal.body.append(
      h('p', { cls: 'lead', text: t('table.pass', { name: of().name }) }),
      button(
        t('table.reveal'),
        () => {
          const half = motionMs('flip') / 2;
          const show = () => {
            if (!modal.isOpen) return;
            reveal();
            modal.focusFirst();
          };
          if (half === 0) return show();
          // the cover turns away; nothing of the other side exists before it stands on its edge
          const away = panel.animate([{ rotate: 'y 0deg' }, { rotate: 'y 90deg' }], {
            duration: half,
            easing: curve('leave'),
          });
          away.onfinish = () => {
            show();
            panel.animate([{ rotate: 'y -90deg' }, { rotate: 'y 0deg' }], {
              duration: half,
              easing: curve('arrive'),
            });
          };
        },
        'btn primary big',
        { attrs: { 'data-act': 'tb-reveal' } },
      ),
    );
  else reveal();
  return { modal, update };
}
