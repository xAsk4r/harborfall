/**
 * Tabletop mode: the map is the screen, the players sit in one strip, and everything else is a sheet
 * that opens and closes. The screen is built once; every change afterwards only touches what differs.
 */
import { confirmDialog, settingsDialog } from '../dialogs';
import { button, h } from '../dom';
import { t, trackName } from '../i18n';
import { icon, type IconId } from '../icons';
import type { Modal } from '../modal';
import type { Settings } from '../model';
import { motionMs } from '../motion';
import { opening } from '../openings';
import { PanelSet } from '../panels';
import { die, eventDie, explain, guarded, options, seal, seatVars, toaster, tools } from '../parts';
import { sky } from '../sea';
import { tableIsland } from './art';
import { cardsDialog, type CardsDialog } from './cards';
import { closingDialog } from './closing';
import {
  RAID_AT,
  arrange,
  endTable,
  nextTurn,
  resumeTable,
  roll,
  setSeat,
  specialBuild,
  type Dice,
  type Rng,
  type Table,
} from './model';
import {
  costsSheet,
  developSheet,
  playerSheet,
  raidSheet,
  referenceSheet,
  sailText,
  setNumber,
} from './sheets';
import { tableGuide } from './words';
import { zoomable } from './zoom';

import './table.css';

export interface TableHost {
  readonly table: Table;
  readonly rng: Rng;
  readonly settings: Settings;
  /** A new session: the island is laid first. */
  readonly fresh: boolean;
  save(t: Table): void;
  changeSettings(next: Settings): void;
  /** Back to the menu; the session stays saved. */
  exit(): void;
  /** Forgets the session and goes to the setup of a new one. */
  restart(): void;
}

/** One place in the strip: seal, name, entered points, and a mark when a gate brought a card. */
function place(i: number, onPress: () => void) {
  const name = h('b', { cls: 'who' });
  const score = h('b', { cls: 'score' });
  const got = h('span', { cls: 'got' }, icon('boon'));
  const el = h(
    'button',
    {
      cls: i % 2 === 1 ? 'place odd' : 'place',
      attrs: { type: 'button', 'data-act': `tb-seat-${i}` },
      style: { ...seatVars(i), '--slot': String((i - 1) / 2) },
      on: { click: onPress },
    },
    seal(i),
    name,
    score,
    got,
  );
  return {
    el,
    update(t_: Table, picked: boolean) {
      const s = t_.seats[i];
      if (!s) return;
      const current = t_.current === i;
      const card = t_.got?.includes(i) ?? false;
      name.textContent = s.name;
      setNumber(score, s.vp);
      got.hidden = !card;
      el.classList.toggle('current', current);
      el.classList.toggle('picked', picked);
      el.setAttribute('aria-expanded', String(picked));
      if (current) el.setAttribute('aria-current', 'true');
      else el.removeAttribute('aria-current');
      el.setAttribute(
        'aria-label',
        [s.name, t('hud.points', { n: s.vp }), ...(card ? [t('table.gotCard')] : [])].join(
          t('log.sep'),
        ),
      );
    },
  };
}

const sideButton = (id: IconId, label: string, act: string): HTMLButtonElement => {
  const b = h('button', {
    cls: 'btn side-btn',
    aria: label,
    attrs: { type: 'button', 'data-act': act, title: label },
  });
  b.append(icon(id), h('span', { text: label }));
  return b;
};

export function showTable(host: HTMLElement, on: TableHost): void {
  let table = on.table;
  let settings = on.settings;
  let folded = false;
  let cards: CardsDialog | null = null;
  let timer = 0;
  const expansion = table.mode === 'expansion';
  const dialogs = new Set<Modal>();
  /** Opened dialogs are closed again when the player leaves the table. */
  const open = (m: Modal): Modal => {
    dialogs.add(m);
    return m.show();
  };

  const change = (next: Table): void => {
    table = next;
    on.save(next);
    update();
  };
  const toast = toaster();

  // ---------- the map ----------
  const map = tableIsland(table.board);
  const whole = button(t('hud.wholeMap'), () => zoom.reset(), 'btn small whole', {
    attrs: { 'data-act': 'whole-map' },
  });
  whole.hidden = true;
  const zoom = zoomable(map.svg, (zoomed) => (whole.hidden = !zoomed));

  // ---------- sheets ----------
  const panels = new PanelSet((id) => {
    // the sheet that changes numbers starts with the player on turn
    if (id === 'table-develop') develop.pick(table.current);
    update();
  });
  const close = () => void panels.close();
  const player = playerSheet(table, {
    close,
    rename: (seat, name) => change(setSeat(table, seat, { name })),
    cards: (seat) => openCards(seat),
  });
  const develop = developSheet(table, {
    close,
    change: (seat, patch) => change(setSeat(table, seat, patch)),
  });
  const raid = raidSheet(close);
  const costs = costsSheet(table, close);
  const reference = referenceSheet(close);

  const press = (i: number) => {
    if (panels.look('table-develop') === 'open') develop.pick(i);
    else if (panels.look('table-player') === 'open' && player.seat === i) close();
    else {
      player.pick(i);
      panels.open('table-player');
    }
    update();
  };

  const openCards = (seat: number) => {
    panels.close();
    cards = cardsDialog(seat, {
      table: () => table,
      set: change,
      say: (why) => toast.say(why),
      win: (i) =>
        open(
          confirmDialog({
            title: t('table.win'),
            text: t('table.winConfirm', { name: table.seats[i]?.name ?? '' }),
            yes: t('table.win'),
            act: 'tb-win-yes',
            cls: table.around && i % 2 === 1 ? 'flip' : '',
            onYes: () => {
              cards?.modal.close();
              change(endTable(table, i));
            },
          }),
        ),
      onClose: () => (cards = null),
    });
    open(cards.modal);
  };

  // ---------- closing ----------
  let closing: Modal | null = null;
  const fresh = () =>
    open(
      confirmDialog({
        title: t('table.newGame'),
        text: t('table.newConfirm'),
        yes: t('table.newGame'),
        act: 'tb-new-yes',
        onYes: () => {
          destroy();
          on.restart();
        },
      }),
    );
  const leave = () => {
    destroy();
    on.exit();
  };
  const syncClosing = () => {
    if (!table.closing) {
      closing?.close();
      closing = null;
    } else
      closing ??= open(
        closingDialog(table, { back: () => change(resumeTable(table)), fresh, menu: leave }),
      );
  };

  // ---------- controls ----------
  const showSettings = () => {
    const m: Modal = settingsDialog(
      settings,
      {
        change: (next) => {
          settings = next;
          on.changeSettings(next);
        },
        help: () => open(tableGuide(table.mode)),
        menu: leave,
      },
      {
        speed: false,
        more: [
          options({
            name: 'tb-around',
            legend: t('table.order'),
            values: ['side', 'around'] as const,
            value: table.around ? 'around' : 'side',
            label: (v) => t(v === 'around' ? 'table.around' : 'table.oneSide'),
            kind: 'segment',
            onChange: (v) => change(arrange(table, v === 'around')),
          }).el,
        ],
        buttons: [
          button(
            t('table.end'),
            () => {
              m.close();
              change(endTable(table, null));
            },
            'btn',
            { attrs: { 'data-act': 'tb-end' } },
          ),
          button(
            t('table.newGame'),
            () => {
              m.close();
              fresh();
            },
            'btn',
            { attrs: { 'data-act': 'tb-new' } },
          ),
        ],
      },
    );
    open(m);
  };
  const badge = h('b', { cls: 'badge', attrs: { dir: 'ltr' } });
  const raidButton = sideButton('ship', t('hud.raiders'), 'tb-raid');
  raidButton.append(badge);
  const costsButton = sideButton('hammer', t('hud.costs'), 'tb-costs');
  const cardsButton = sideButton('cards', t('table.cards'), 'tb-reference');
  const foldButton = sideButton('expand', t('table.hidePanel'), 'tb-panel');
  foldButton.addEventListener('click', () => {
    folded = !folded;
    if (folded) panels.close();
    update();
  });
  const developLabel = t(expansion ? 'x.chartToggle' : 'table.vp');
  const developButton = sideButton('crown', developLabel, 'tb-develop');
  developButton.classList.add('grow');

  const places = table.seats.map((_, i) => place(i, () => press(i)));
  const total = h('b', { cls: 'total', attrs: { 'aria-hidden': 'true' } });
  const dice = h('span', { cls: 'dice', attrs: { 'aria-hidden': 'true' } });
  /** The same total, upside down for whoever sits across the table. */
  const far = h('b', { cls: 'far', attrs: { 'aria-hidden': 'true' } });
  const result = h('div', { cls: 'result' }, total, dice);
  const turn = h('b');
  const news = h('span');
  const spoken = h('span', { cls: 'sr-only' });
  const status = h('p', { cls: 'status panel', attrs: { role: 'status' } }, turn, spoken, news);
  const main = h('button', {
    cls: 'btn primary main',
    attrs: { type: 'button' },
    on: {
      click: guarded(
        () => (table.dice === null ? throwDice() : change(nextTurn(table))),
        () => undefined,
      ),
    },
  });

  const throwDice = () => {
    const ms = motionMs('toss') + motionMs('home');
    if (ms > 0)
      timer = window.setTimeout(() => {
        timer = 0;
        update();
      }, ms);
    change(roll(table, on.rng));
  };

  const root = h(
    'main',
    { cls: `tb${table.seats.length > 4 ? ' big' : ''}` },
    zoom.frame,
    sky(),
    whole,
    tools({ home: leave, help: () => open(tableGuide(table.mode)), settings: showSettings }),
    h(
      'nav',
      { cls: 'side', aria: t('hud.panels') },
      expansion ? raidButton : null,
      costsButton,
      expansion ? cardsButton : null,
      foldButton,
    ),
    ...(expansion ? [raid.el, reference.el] : []),
    costs.el,
    player.el,
    develop.el,
    status,
    far,
    h(
      'div',
      { cls: 'dock' },
      h(
        'div',
        { cls: 'places', aria: t('hud.playersLabel'), attrs: { role: 'group' } },
        ...places.map((p) => p.el),
      ),
      developButton,
      result,
      main,
    ),
    toast.el,
  );
  if (expansion) {
    panels.add('table-raid', raid.el, raidButton);
    panels.add('table-cards', reference.el, cardsButton);
  }
  panels.add('table-costs', costs.el, costsButton);
  panels.add('table-player', player.el);
  panels.add('table-develop', develop.el, developButton);

  // ---------- one update for every change ----------
  let shown: Dice | null | undefined;
  function update(): void {
    const d = table.dice;
    const rolling = timer !== 0;
    const sum = d === null ? 0 : d.a + d.b;
    const seat = table.seats[table.current];
    if (d !== shown) {
      shown = d;
      dice.replaceChildren(
        ...(d === null
          ? []
          : [die(d.a, expansion), die(d.b), ...(d.event === null ? [] : [eventDie(d.event)])]),
      );
    }
    result.classList.toggle('rolling', rolling);
    result.hidden = d === null;
    setNumber(total, sum);
    setNumber(far, sum);
    far.hidden = d === null || rolling;
    // nothing gives the total away while the dice are in the air
    map.light(rolling || sum === 7 ? 0 : sum);
    turn.textContent = t('table.turn', { name: seat?.name ?? '' });
    spoken.textContent = d === null || rolling ? '' : ` ${t('table.rolled', { n: sum })}. `;
    news.textContent = rolling ? '' : newsOf(table);
    for (const [k, v] of Object.entries(seatVars(table.current))) status.style.setProperty(k, v);
    badge.textContent = `${table.raiders}/${RAID_AT}`;
    raidButton.classList.toggle('danger', table.raiders >= RAID_AT);
    raidButton.setAttribute('aria-label', `${t('hud.raiders')}: ${sailText(table.raiders)}`);

    const label = t(d === null ? 'table.roll' : 'table.next');
    main.textContent = label;
    main.setAttribute('aria-label', label);
    main.dataset['act'] = d === null ? 'tb-roll' : 'tb-next';
    explain(main, rolling ? t('table.rolling') : null);

    const phone = window.innerWidth <= 700;
    const foldLabel = t(folded ? 'table.showPanel' : phone ? 'table.hideTools' : 'table.hidePanel');
    (foldButton.lastElementChild as HTMLElement).textContent = foldLabel;
    foldButton.setAttribute('aria-label', foldLabel);
    foldButton.title = foldLabel;
    foldButton.setAttribute('aria-pressed', String(folded));
    root.classList.toggle('fold', folded);
    // folded, everyone shares the one bottom strip
    root.classList.toggle('around', table.around === true && !folded);
    for (const s of [player, develop])
      s.el.classList.toggle('flip', table.around === true && !folded && s.seat % 2 === 1);

    const picked =
      panels.look('table-develop') === 'open'
        ? develop.seat
        : panels.look('table-player') === 'open'
          ? player.seat
          : -1;
    places.forEach((p, i) => p.update(table, i === picked));
    for (const s of [raid, player, develop]) s.update(table);
    cards?.update();
    syncClosing();
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !document.querySelector('.modal-backdrop:not(.leaving)')) close();
  };
  document.addEventListener('keydown', onKey);
  function destroy(): void {
    window.clearTimeout(timer);
    document.removeEventListener('keydown', onKey);
    panels.destroy();
    for (const m of dialogs) m.close();
  }

  host.replaceChildren(root);
  update();
  if (on.fresh) opening(root, () => undefined);
}

/** The line under "whose turn": what the roll means for everyone. */
function newsOf(now: Table): string {
  const d = now.dice;
  if (d === null) return specialBuild(now) ? t('table.special') : '';
  return [
    ...(d.a + d.b === 7 ? [t('table.seven')] : []),
    ...(d.event === 'sail'
      ? [sailText(now.raiders)]
      : d.event !== null
        ? [t('table.event', { track: trackName(d.event) })]
        : []),
  ].join(t('log.sep'));
}
