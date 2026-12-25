/**
 * Tabletop mode: the map is the screen, the players sit in one strip, and everything else is a sheet
 * that opens and closes. The screen is built once; every change afterwards only touches what differs.
 */
import { sound } from '../../render/sound';
import { confirmDialog, settingsDialog } from '../dialogs';
import type { Cues } from '../cues';
import { button, h } from '../dom';
import { t, trackName } from '../i18n';
import { icon, type IconId } from '../icons';
import type { Modal } from '../modal';
import type { Settings } from '../model';
import { Moments } from '../moments';
import { opening } from '../openings';
import { PanelSet } from '../panels';
import { explain, guarded, options, seal, seatVars, toaster, tools } from '../parts';
import { sky } from '../sea';
import { tableIsland } from './art';
import { cardsDialog, type CardsDialog } from './cards';
import { closingDialog } from './closing';
import { diceTray } from './dice';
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
    score,
    got,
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
  /** What the screen tells: it stays behind while the dice are on their way. */
  let told = table;
  /** The dice on their way, and whether they have come down. */
  let flight: Cues | null = null;
  let landed = true;
  let settings = on.settings;
  let folded = false;
  let cards: CardsDialog | null = null;
  const expansion = table.mode === 'expansion';
  const dialogs = new Set<Modal>();
  /** Opened dialogs are closed again when the player leaves the table. */
  const open = (m: Modal): Modal => {
    dialogs.add(m);
    return m.show();
  };

  const change = (next: Table): void => {
    // nothing waits for dice: whatever they brought is told first
    flight?.finish();
    table = next;
    on.save(next);
    tell();
  };
  /** Shows the table as it is now, and what is new in it. */
  const tell = (): void => {
    const was = told;
    told = table;
    update();
    if (was !== told) react(was, told);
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
              sound.play('win');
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
    const was = map.place();
    folded = !folded;
    if (folded) panels.close();
    update();
    // the island takes the room, or gives it back, in front of everyone's eyes
    if (whole.hidden) map.glide(was);
  });
  const developLabel = t(expansion ? 'x.chartToggle' : 'table.vp');
  const developButton = sideButton('crown', developLabel, 'tb-develop');
  developButton.classList.add('grow');

  const places = table.seats.map((_, i) => place(i, () => press(i)));
  const total = h('b', { cls: 'total', attrs: { 'aria-hidden': 'true' } });
  const dice = diceTray(expansion);
  /** The same total, upside down for whoever sits across the table. */
  const far = h('b', { cls: 'far', attrs: { 'aria-hidden': 'true' } });
  const result = h('div', { cls: 'result' }, total, dice.el);
  const turn = h('b');
  const news = h('span');
  const spoken = h('span', { cls: 'sr-only' });
  const status = h('p', { cls: 'status panel', attrs: { role: 'status' } }, turn, spoken, news);
  const main = h('button', {
    cls: 'btn primary main',
    attrs: { type: 'button' },
    on: {
      click: guarded(
        () => {
          if (table.dice === null) throwDice();
          else change(nextTurn(table));
        },
        () => undefined,
      ),
    },
  });

  // ---------- what moves ----------
  /** Every second player sits across the table and reads from there. */
  const across = (seat: number): boolean => table.around === true && !folded && seat % 2 === 1;
  const middle = (el: Element) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  const moments = new Moments((who) => {
    const p = who === 'bank' ? undefined : places[who];
    return p ? middle(p.el) : null;
  });

  const throwDice = () => {
    moments.quiet();
    sound.play('dice');
    table = roll(table, on.rng);
    on.save(table);
    const d = table.dice;
    const thrower = places[table.current];
    if (d === null || !thrower) return;
    landed = false;
    // the bar makes room for the dice first, so they know where their home is
    update();
    flight = dice.toss(d, {
      from: middle(thrower.el),
      over: middle(map.svg),
      far: across(table.current),
      landed: () => {
        landed = true;
        update();
        for (const n of [total, far]) moments.appear(n);
      },
      home: () => {
        flight = null;
        tell();
      },
    });
    if (flight) return;
    landed = true;
    tell();
  };

  /** Everything new that all may see. Private cards and city levels never show up here. */
  function react(was: Table, now: Table): void {
    if (now.turn !== was.turn) {
      const [a, b] = [places[was.current], places[now.current]];
      moments.slip(turn);
      if (a && b) moments.handOver(a.el.getBoundingClientRect(), b.el.getBoundingClientRect());
      moments.banner({
        seat: now.current,
        sign: 'anchor',
        title: t('table.turn', { name: now.seats[now.current]?.name ?? '' }),
        wait: 'slide',
        flip: across(now.current),
      });
      return;
    }
    now.seats.forEach((s, i) => {
      const more = s.vp - (was.seats[i]?.vp ?? s.vp);
      const p = places[i];
      if (!p || more === 0) return;
      moments.pop(p.score);
      if (more > 0) moments.rise(middle(p.score), more, across(i));
    });
    if (now.dice === was.dice || now.dice === null) return;
    // ---- the roll is home ----
    moments.slip(news);
    now.got?.forEach((seat, nth) => {
      const p = places[seat];
      if (!p) return;
      sound.play('card');
      p.got.classList.add('coming');
      moments.deal(middle(dice.el), middle(p.got), nth, () => {
        p.got.classList.remove('coming');
        moments.appear(p.got);
      });
    });
    if (now.dice.event !== 'sail') return;
    sound.play('robber');
    moments.appear(badge);
    if (now.raiders < RAID_AT) return;
    moments.banner({
      seat: now.current,
      sign: 'swords',
      title: t('table.landed'),
      sub: t('table.compare'),
      wait: 'raidForces',
      landfall: true,
      flip: across(now.current),
    });
  }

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
    const rolling = !landed;
    /** Down, but what they mean is told when they are home. */
    const waiting = rolling || flight !== null;
    const sum = d === null ? 0 : d.a + d.b;
    const seat = table.seats[table.current];
    if (d !== shown) {
      shown = d;
      dice.show(d);
    }
    result.classList.toggle('rolling', rolling);
    result.classList.toggle('out', d === null);
    // the last total stays readable while it fades
    if (d !== null) for (const n of [total, far]) setNumber(n, sum);
    far.hidden = d === null || rolling;
    // nothing gives the total away while the dice are in the air
    map.light(rolling || sum === 7 ? 0 : sum);
    turn.textContent = t('table.turn', { name: seat?.name ?? '' });
    spoken.textContent = d === null || waiting ? '' : ` ${t('table.rolled', { n: sum })}. `;
    const line = waiting ? '' : newsOf(table);
    if (news.textContent !== line) news.textContent = line;
    for (const [k, v] of Object.entries(seatVars(table.current))) status.style.setProperty(k, v);
    badge.textContent = `${told.raiders}/${RAID_AT}`;
    raidButton.classList.toggle('danger', told.raiders >= RAID_AT);
    raidButton.setAttribute('aria-label', `${t('hud.raiders')}: ${sailText(told.raiders)}`);

    const label = t(d === null ? 'table.roll' : 'table.next');
    main.textContent = label;
    main.setAttribute('aria-label', label);
    main.dataset['act'] = d === null ? 'tb-roll' : 'tb-next';
    explain(main, waiting ? t('table.rolling') : null);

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
    places.forEach((p, i) => p.update(told, i === picked));
    for (const s of [raid, player, develop]) s.update(told);
    cards?.update();
    syncClosing();
  }

  // a tap anywhere hurries the dice along, as it does in a computer game
  const hurry = () => flight?.rush();
  const onKey = (e: KeyboardEvent) => {
    if (!e.repeat) hurry();
    if (e.key === 'Escape' && !document.querySelector('.modal-backdrop:not(.leaving)')) close();
  };
  document.addEventListener('keydown', onKey);
  document.addEventListener('pointerdown', hurry, true);
  function destroy(): void {
    flight?.stop();
    document.removeEventListener('pointerdown', hurry, true);
    document.removeEventListener('keydown', onKey);
    panels.destroy();
    for (const m of dialogs) m.close();
  }

  host.replaceChildren(root, moments.root);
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
