import {
  ACTIVATE_COST,
  BUILD_COSTS,
  KNIGHT_COST,
  RAMPART_COST,
  RESOURCES,
  type DevCard,
  type PlayerId,
} from '../engine';
import { DEFAULT_THEME, css, type Theme } from '../render/theme';
import { button, clear, h } from './dom';
import { devDesc, devName, fmtHand, playerName, resName, t } from './i18n';
import {
  renderBoons,
  renderChart,
  renderChoice,
  renderCommodities,
  renderMeter,
  type ExpHandlers,
} from './expansion';
import type { HudHandlers, HudModel, PlayerPanel } from './model';
import type { Moment } from '../render/moment';
import { Moments } from './moments';

import './hud.css';
import './motion.css';

const SEAT = DEFAULT_THEME.players;
/** The seat emblems painted on the board pieces, repeated on the player panels. */
const EMBLEM = ['●', '▲', '■', '◆'] as const;

function avatar(id: PlayerId): HTMLElement {
  const p = SEAT[id] as Theme['players'][number];
  const e = h('span', {
    cls: `avatar pat-${p.pattern}`,
    text: EMBLEM[id] ?? '',
    aria: t('hud.avatarAria', { name: playerName(id) }),
    attrs: { role: 'img' },
    style: { '--pc': css(p.color), '--pd': css(p.dark) },
  });
  return e;
}

function costPips(cost: Record<(typeof RESOURCES)[number], number>): HTMLElement {
  return h(
    'span',
    { cls: 'pips', aria: fmtHand(cost), attrs: { role: 'img' } },
    ...RESOURCES.flatMap((r) =>
      Array.from({ length: cost[r] }, () =>
        h('i', { cls: `pip res-${r}`, attrs: { 'aria-hidden': 'true' } }),
      ),
    ),
  );
}

/** HTML/CSS heads-up display. It shows the model it is given and reports clicks; no rules here. */
/** Show/hide buttons for the panels around the board; what was hidden stays hidden. */
function panelDock(panels: readonly (readonly [HTMLElement, string, boolean])[]): HTMLElement {
  const KEY = 'harborfall.hiddenPanels';
  let hidden = new Set<string>();
  try {
    hidden = new Set((localStorage.getItem(KEY) ?? '').split(',').filter(Boolean));
  } catch {
    // no storage: everything starts visible
  }
  const dock = h('div', {
    cls: 'panel-dock',
    attrs: { role: 'group', 'aria-label': t('hud.panels') },
  });
  panels.forEach(([panel, label, expansionOnly], i) => {
    const id = String(i);
    const b = h('button', {
      cls: 'btn small',
      text: label,
      attrs: { type: 'button', 'data-panel': id, ...(expansionOnly ? { 'data-x': '' } : {}) },
    });
    const apply = () => {
      const off = hidden.has(id);
      panel.classList.toggle('folded', off);
      b.classList.toggle('off', off);
      b.setAttribute('aria-pressed', String(!off));
    };
    b.addEventListener('click', () => {
      if (!hidden.delete(id)) hidden.add(id);
      apply();
      try {
        localStorage.setItem(KEY, [...hidden].join(','));
      } catch {
        // not remembered
      }
    });
    apply();
    dock.append(b);
  });
  return dock;
}

export class Hud {
  readonly root = h('div', { cls: 'hud' });
  private readonly opp = h('header', {
    cls: 'hud-opp',
    attrs: { role: 'group', 'aria-label': t('hud.playersLabel') },
  });
  private readonly bank = h('div', { cls: 'hud-bank paper', text: t('hud.bank') });
  private readonly status = h('div', { cls: 'hud-status paper', attrs: { role: 'status' } });
  private readonly me = h('div', { cls: 'hud-me paper' });
  private readonly hand = h('div', { cls: 'fan hand', attrs: { role: 'group' } });
  private readonly devFan = h('div', {
    cls: 'fan devs base-only',
    attrs: { role: 'group', 'aria-label': t('hud.devHand') },
  });
  private readonly diceBox = h('div', { cls: 'dice' });
  // ---- expansion parts (hidden in base games) ----
  private readonly meter = h('div', {
    cls: 'hud-meter paper',
    attrs: { role: 'img', id: 'hud-meter' },
  });
  private readonly chart = h(
    'aside',
    { cls: 'hud-chart paper', attrs: { 'aria-label': t('x.chart'), id: 'hud-chart' } },
    h('h2', { text: t('x.chart') }),
  );
  private readonly comFan = h('div', { cls: 'fan coms', attrs: { role: 'group' } });
  private readonly boonFan = h('div', { cls: 'fan boons', attrs: { role: 'group' } });
  private readonly boonWarn = h('p', { cls: 'boon-warn', attrs: { role: 'status' } });
  private readonly choiceBox = h('section', {
    cls: 'hud-choice paper',
    attrs: { role: 'group', id: 'hud-choice' },
  });
  private chartToggle: HTMLButtonElement | null = null;
  private dock: HTMLElement | null = null;
  private xOn: ExpHandlers | null = null;
  private readonly turnBox = h('div', { cls: 'hud-turn' });
  private readonly logList = h('ol', { cls: 'log-list' });
  private readonly logBox = h(
    'aside',
    { cls: 'hud-log paper', attrs: { 'aria-label': t('hud.logTitle'), id: 'hud-log' } },
    h('h2', { text: t('hud.logTitle') }),
    this.logList,
  );
  private readonly costsBox = h(
    'aside',
    { cls: 'hud-costs paper', attrs: { 'aria-label': t('hud.costsTitle'), id: 'hud-costs' } },
    h('h2', { text: t('hud.costsTitle') }),
    ...(['road', 'ship', 'settlement', 'city', 'dev'] as const).map((k) =>
      h(
        'div',
        { cls: `cost-row${k === 'dev' ? ' base-only' : k === 'ship' ? ' sea-only' : ''}` },
        h('span', { text: t(`hud.costs${k[0]?.toUpperCase()}${k.slice(1)}` as 'hud.costsRoad') }),
        costPips(BUILD_COSTS[k]),
      ),
    ),
    ...(
      [
        ['x.costKnight', KNIGHT_COST],
        ['x.costActivate', ACTIVATE_COST],
        ['x.costRampart', RAMPART_COST],
      ] as const
    ).map(([k, c]) => h('div', { cls: 'cost-row x-only' }, h('span', { text: t(k) }), costPips(c))),
  );
  /** The viewer's points by source; it joins the costs panel in seafaring games. */
  private readonly scoreBox = h('div', { cls: 'score sea-only' });
  private readonly armBtn: HTMLButtonElement;
  private readonly fitBtn: HTMLButtonElement;
  private sea = false;
  private readonly live = h('div', {
    cls: 'sr-only',
    attrs: { 'aria-live': 'polite', role: 'status' },
  });
  private readonly toastBox = h('div', { cls: 'hud-toast', attrs: { role: 'alert' } });
  private toastTimer = 0;
  private readonly devBox = h('pre', { cls: 'hud-dev', attrs: { 'aria-hidden': 'true' } });
  private readonly btn: Record<string, HTMLButtonElement> = {};
  private panels: HTMLElement[] = [];
  private logCount = -1;
  private readonly moments = new Moments((who) => this.anchorFor(who));
  /** Points last shown per seat, to notice when someone scores. */
  private readonly shownVp = new Map<PlayerId, number>();

  constructor(host: HTMLElement, on: HudHandlers) {
    const act = h('div', {
      cls: 'hud-actions',
      attrs: { role: 'group', 'aria-label': t('hud.actionsLabel') },
    });
    const add = (id: string, label: string, fn: () => void, cls = 'btn') => {
      const b = button(label, fn, cls, { attrs: { 'data-act': id } });
      this.btn[id] = b;
      return b;
    };
    act.append(
      add('roll', t('hud.roll'), on.roll, 'btn primary'),
      add('road', t('hud.road'), () => on.mode('road'), 'btn build'),
      add('ship', t('hud.ship'), () => on.mode('ship'), 'btn build sea-only'),
      add('moveShip', t('hud.moveShip'), on.moveShip, 'btn sea-only'),
      add('settlement', t('hud.settlement'), () => on.mode('settlement'), 'btn build'),
      add('city', t('hud.city'), () => on.mode('city'), 'btn build'),
      add('buyDev', t('hud.buyDev'), on.buyDev, 'btn base-only'),
      add('trade', t('hud.trade'), on.trade),
      add('endTurn', t('hud.endTurn'), on.endTurn, 'btn primary'),
    );
    // On small screens a panel opens as a sheet that covers its own button, so it closes itself.
    const sheets: (() => void)[] = [];
    const toggle = (target: HTMLElement, label: string) => {
      const set = (open: boolean) => {
        target.classList.toggle('open', open);
        b.setAttribute('aria-expanded', String(open));
      };
      const b = h('button', {
        cls: 'btn small narrow-only',
        text: label,
        aria: label,
        attrs: { type: 'button', 'aria-expanded': 'false', 'aria-controls': target.id },
        on: {
          click: () => {
            const open = !target.classList.contains('open');
            for (const close of sheets) close();
            set(open);
          },
        },
      });
      target.prepend(
        h('button', {
          cls: 'btn small sheet-x',
          text: `✕ ${t('dlg.close')}`,
          aria: t('dlg.close'),
          attrs: { type: 'button' },
          on: {
            click: () => {
              set(false);
              b.focus();
            },
          },
        }),
      );
      sheets.push(() => set(false));
      return b;
    };
    const gear = h('button', {
      cls: 'btn small gear',
      text: '⚙',
      aria: t('hud.settings'),
      attrs: { type: 'button', title: t('hud.settings') },
      on: { click: () => on.settings() },
    });
    this.dock = panelDock([
      [this.logBox, t('hud.log'), false],
      [this.costsBox, t('hud.costs'), false],
      [this.chart, t('x.chartToggle'), true],
      [this.meter, t('hud.raiders'), true],
    ]);
    this.chartToggle = toggle(this.chart, t('x.chartToggle'));
    // the chart folds away below 1200px, earlier than the log and costs
    this.chartToggle.className = 'btn small chart-toggle';
    const xb = (id: string, label: string, fn: () => void) => {
      const b = button(label, fn, 'btn x-only', { attrs: { 'data-act': id } });
      this.btn[id] = b;
      return b;
    };
    act.append(
      xb('x-knights', t('x.knights'), () => this.xOn?.knights()),
      xb('x-rampart', t('x.rampart'), () => this.xOn?.rampart()),
      xb('x-exchange', t('x.exchange'), () => this.xOn?.exchange()),
      xb('x-discardBoon', t('x.discardBoon'), () => this.xOn?.discardBoon()),
    );
    this.boonWarn.hidden = true;
    this.choiceBox.hidden = true;
    this.costsBox.append(this.scoreBox);
    this.fitBtn = button(t('hud.wholeMap'), on.wholeMap, 'btn small fit-btn', {
      attrs: { 'data-act': 'whole-map' },
    });
    this.fitBtn.hidden = true;
    this.armBtn = button(t('hud.armedOk'), on.confirmSpot, 'btn primary arm-btn', {
      attrs: { 'data-act': 'confirm-spot' },
    });
    this.armBtn.hidden = true;
    const tools = h(
      'div',
      { cls: 'hud-tools' },
      this.turnBox,
      this.chartToggle,
      toggle(this.costsBox, t('hud.costs')),
      toggle(this.logBox, t('hud.log')),
      gear,
    );
    const bottom = h(
      'footer',
      { cls: 'hud-bottom' },
      this.choiceBox,
      this.boonWarn,
      h('div', { cls: 'status-row' }, this.status, this.armBtn, this.fitBtn),
      h(
        'div',
        { cls: 'hud-row' },
        this.me,
        this.hand,
        this.comFan,
        this.devFan,
        this.boonFan,
        this.diceBox,
      ),
      act,
    );
    this.root.append(
      h('div', { cls: 'hud-top' }, this.opp, this.meter),
      tools,
      this.costsBox,
      this.logBox,
      this.chart,
      this.dock as HTMLElement,
      this.bank,
      bottom,
      this.live,
      this.toastBox,
      this.devBox,
      this.moments.root,
    );
    host.append(this.root);
    // award icons and late images change the top panels' height: keep the rows below them clear
    new ResizeObserver(() => {
      const end = Math.round(this.opp.getBoundingClientRect().bottom);
      this.root.style.setProperty('--opp-end', `${end}px`);
      on.resized();
    }).observe(this.opp.parentElement as HTMLElement);
  }

  /** Short message for refused actions. */
  toast(text: string, tone: 'error' | 'info' = 'error'): void {
    this.toastBox.textContent = text;
    this.toastBox.classList.toggle('info', tone === 'info');
    this.toastBox.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastBox.classList.remove('show'), 3500);
  }

  /** Answers a beat of the board's playback; `viewer` is the person at the screen, if any. */
  moment(m: Moment, viewer: PlayerId | null): void {
    if (m.kind === 'roll' || m.kind === 'landed') {
      // the panel must not give the result away while the dice are still in the air
      this.diceBox.classList.toggle('rolling', m.kind === 'roll');
      if (m.kind === 'landed') this.moments.pop(this.diceBox);
    } else if (m.kind === 'turn') {
      this.moments.pulse(m.player);
      if (m.player === viewer) this.moments.banner(m.player, '⚓', t('fx.yourTurn'));
    } else if (m.kind === 'arrive') {
      this.moments.pulse(m.who);
      if (m.who === viewer) this.moments.pop(this.hand);
    } else {
      const title = t(
        m.kind === 'army' ? 'hud.largest' : this.sea ? 'hud.longestRoute' : 'hud.longest',
      );
      const who = t('fx.award', { name: playerName(m.player) });
      this.moments.pulse(m.player);
      // the ribbon lets the light run along the road first
      if (m.kind === 'army') this.moments.banner(m.player, '⚔', title, who);
      else this.moments.banner(m.player, '🛤', title, who, 900);
      this.announce(`${title}: ${who}`);
    }
  }

  /** Spoken text for screen readers (board focus, prompts). */
  announce(text: string): void {
    this.live.textContent = text;
  }

  private panel(p: PlayerPanel): HTMLElement {
    const name = playerName(p.id);
    const awards = [
      p.longestRoad &&
        h('span', {
          cls: 'award',
          text: '🛤',
          aria: t(this.sea ? 'hud.longestRoute' : 'hud.longest'),
          attrs: { role: 'img', title: t(this.sea ? 'hud.longestRoute' : 'hud.longest') },
        }),
      p.largestArmy &&
        h('span', {
          cls: 'award',
          text: '⚔',
          aria: t('hud.largest'),
          attrs: { role: 'img', title: t('hud.largest') },
        }),
    ];
    return h(
      'section',
      {
        cls: `pcard paper${p.active ? ' active' : ''}`,
        aria: t('hud.playerAria', {
          name,
          points: t('hud.points', { n: p.vp }),
          cards: t('hud.cards', { n: p.cards }),
          dev: t('hud.devCount', { n: p.devCards }),
          knights: t('hud.knights', { n: p.knights }),
        }).concat(
          p.x
            ? `. ${t('x.oppStrength', { n: p.x.strength })}. ${t('x.oppLevels', {
                c: p.x.levels[0],
                p: p.x.levels[1],
                a: p.x.levels[2],
              })}. ${t('x.oppBoons', { n: p.x.boons })}`
            : '',
          p.islands ? `. ${t('hud.islands', { n: p.islands })}` : '',
        ),
        attrs: { 'data-seat': String(p.id), role: 'group', tabindex: '0' },
      },
      avatar(p.id),
      h(
        'div',
        { cls: 'pinfo', attrs: { 'aria-hidden': 'true' } },
        h('b', { text: p.you ? `${name} (${t('hud.you')})` : name }),
        h('span', { cls: 'vp', text: t('hud.points', { n: p.vp }) }),
        h(
          'span',
          { cls: 'sub' },
          h('span', { text: `🂠 ${p.cards}` }),
          h('span', { text: `✦ ${p.devCards}` }),
          h('span', { text: `♞ ${p.knights}` }),
          p.islands ? h('span', { cls: 'isl', text: `◉ +${p.islands}` }) : null,
          ...awards,
        ),
        p.x
          ? h(
              'span',
              { cls: 'sub xsub' },
              h('span', { cls: 'kn', text: `⚔ ${p.x.strength}` }),
              h('span', { cls: 'lv', text: p.x.levels.join('·') }),
              h('span', { cls: 'bn', text: `❖ ${p.x.boons}` }),
            )
          : null,
      ),
    );
  }

  update(m: HudModel): void {
    this.sea = m.sea !== undefined;
    this.root.classList.toggle('sea-mode', this.sea);
    clear(this.opp);
    this.panels = [];
    for (const p of m.players) {
      if (p.you) continue;
      const el = this.panel(p);
      this.panels[p.id] = el;
      this.opp.append(el);
    }
    const mine = m.players.find((p) => p.you);
    clear(this.me);
    if (mine) {
      this.me.append(
        avatar(mine.id),
        h(
          'div',
          { cls: 'pinfo' },
          h('b', { text: `${playerName(mine.id)} (${t('hud.you')})` }),
          h('span', { cls: 'vp', text: t('hud.points', { n: mine.vp }) }),
          h('span', {
            cls: 'sub',
            text: t(m.sea ? 'hud.piecesSea' : 'hud.pieces', {
              r: mine.piecesLeft.road,
              h: m.sea?.shipsLeft ?? 0,
              s: mine.piecesLeft.settlement,
              c: mine.piecesLeft.city,
            }),
          }),
        ),
      );
      this.me.classList.toggle('active', mine.active);
    }
    if (m.sea) this.renderScore(m.sea);
    if (this.status.textContent !== m.status) this.status.textContent = m.status;
    this.turnBox.textContent = t('hud.turn', { n: m.turn });

    // fanned resource cards: one card per resource held, count on the face
    clear(this.hand);
    const held = RESOURCES.filter((r) => m.hand[r] > 0);
    this.hand.setAttribute(
      'aria-label',
      held.length ? t('hud.handLabel', { hand: fmtHand(m.hand) }) : t('hud.handEmpty'),
    );
    held.forEach((r, i) => {
      const mid = (held.length - 1) / 2;
      this.hand.append(
        h(
          'div',
          {
            cls: `rcard res-${r}`,
            aria: t('hud.cardAria', { n: m.hand[r], res: resName(r) }),
            attrs: { role: 'img', 'data-res': r },
            style: { '--rot': `${(i - mid) * 7}deg`, '--lift': `${Math.abs(i - mid) * 3}px` },
          },
          h('span', { cls: 'art', attrs: { 'aria-hidden': 'true' } }),
          h('b', { cls: 'n', text: String(m.hand[r]), attrs: { 'aria-hidden': 'true' } }),
          h('span', { cls: 'nm', text: resName(r), attrs: { 'aria-hidden': 'true' } }),
        ),
      );
    });

    clear(this.devFan);
    m.devCards.forEach((d, i) => {
      const mid = (m.devCards.length - 1) / 2;
      const note = d.playable ? '' : d.isNew ? t('hud.devNew') : t('hud.devUnplayable');
      const b = h('button', {
        cls: `rcard dev${d.playable ? ' playable' : ''}`,
        aria: `${t('hud.devAria', { name: devName(d.kind), desc: devDesc(d.kind) })}${note ? ` (${note})` : ''}`,
        attrs: {
          type: 'button',
          ...(d.playable ? {} : { 'aria-disabled': 'true' }),
          'data-dev': d.kind,
        },
        style: { '--rot': `${(i - mid) * 7}deg`, '--lift': `${Math.abs(i - mid) * 3}px` },
        on: {
          click: () => {
            if (d.playable) this.onPlayDev?.(d.kind);
          },
        },
      });
      b.append(
        h('b', { cls: 'nm', text: devName(d.kind), attrs: { 'aria-hidden': 'true' } }),
        h('span', { cls: 'ds', text: devDesc(d.kind), attrs: { 'aria-hidden': 'true' } }),
      );
      this.devFan.append(b);
    });

    clear(this.diceBox);
    if (m.dice) {
      this.diceBox.setAttribute('aria-label', t('hud.dice', { a: m.dice[0], b: m.dice[1] }));
      this.diceBox.setAttribute('role', 'img');
      for (const n of m.dice)
        this.diceBox.append(
          h('span', { cls: 'die', text: String(n), attrs: { 'aria-hidden': 'true' } }),
        );
    } else {
      this.diceBox.removeAttribute('role');
      this.diceBox.removeAttribute('aria-label');
    }

    for (const [id, b] of Object.entries(this.btn)) {
      if (id.startsWith('x-')) continue;
      const ok = m.can[id as keyof HudModel['can']];
      b.disabled = !ok;
      if (['road', 'ship', 'settlement', 'city'].includes(id))
        b.setAttribute('aria-pressed', String(m.mode === id));
      b.classList.toggle('on', m.mode === id);
    }

    if (m.log.length !== this.logCount) {
      this.logCount = m.log.length;
      clear(this.logList);
      for (const line of m.log.slice(-60)) this.logList.append(h('li', { text: line }));
      this.logList.lastElementChild?.scrollIntoView({ block: 'nearest' });
      this.logBox.scrollTop = this.logBox.scrollHeight;
    }
    this.devBox.hidden = m.dev === null;
    this.devBox.textContent = m.dev ?? '';
    this.updateX(m);
    for (const p of m.players) {
      const was = this.shownVp.get(p.id);
      this.shownVp.set(p.id, p.vp);
      if (was !== undefined && p.vp > was) this.moments.gain(p.id, p.vp - was);
    }
  }

  /** The viewer's points and pieces: phones have no own-player panel, so this is where they show. */
  private renderScore(sea: NonNullable<HudModel['sea']>): void {
    const total = sea.score.reduce((n, p) => n + p.points, 0);
    clear(this.scoreBox);
    this.scoreBox.append(
      h(
        'h2',
        {},
        t('score.title'),
        h('b', { text: t('score.total', { n: total, max: sea.target }) }),
      ),
      ...sea.score.map((p) =>
        h(
          'div',
          { cls: 'cost-row', attrs: { 'data-score': p.key } },
          h('span', { text: t(`score.${p.key}`) }),
          h('b', { text: String(p.points) }),
        ),
      ),
    );
  }

  /** Shows the confirm button while a finger-chosen spot waits. */
  setArmed(on: boolean): void {
    if (this.armBtn.hidden === !on) return;
    this.armBtn.hidden = !on;
    if (on) this.announce(t('hud.armed'));
  }

  /** The camera left the fitted view: offer the way back. */
  setMoved(on: boolean): void {
    this.fitBtn.hidden = !on;
  }

  private updateX(m: HudModel): void {
    const x = m.x;
    this.root.classList.toggle('x-mode', x !== undefined);
    for (const e of [this.meter, this.chart, this.comFan, this.boonFan]) e.hidden = x === undefined;
    if (this.chartToggle) this.chartToggle.hidden = x === undefined;
    for (const b of this.dock?.querySelectorAll<HTMLElement>('[data-x]') ?? [])
      b.hidden = x === undefined;
    if (!x || !this.xOn) {
      this.boonWarn.hidden = true;
      // the base game at sea has choices too: move ship, robber or pirate, gold
      renderChoice(this.choiceBox, this.xOn ? (m.choice ?? null) : null, this.xOn ?? this.noop);
      return;
    }
    renderMeter(this.meter, x);
    renderChart(this.chart, x, this.xOn);
    renderCommodities(this.comFan, x);
    renderBoons(this.boonFan, this.boonWarn, x, this.xOn);
    const can = {
      'x-knights': x.can.knights,
      'x-rampart': x.can.rampart,
      'x-exchange': x.can.exchange,
      'x-discardBoon': x.can.discardBoon,
    };
    for (const [id, ok] of Object.entries(can)) {
      const b = this.btn[id];
      if (b) b.disabled = !ok;
    }
    const d = this.btn['x-discardBoon'];
    if (d) d.hidden = !x.can.discardBoon;
    renderChoice(this.choiceBox, m.choice ?? null, this.xOn);
  }

  private readonly noop: ExpHandlers = {
    improve: () => undefined,
    knights: () => undefined,
    rampart: () => undefined,
    exchange: () => undefined,
    discardBoon: () => undefined,
    boon: () => undefined,
    choose: () => undefined,
    done: () => undefined,
    cancel: () => undefined,
  };

  setExpHandlers(on: ExpHandlers): void {
    this.xOn = on;
  }

  private onPlayDev: ((k: DevCard) => void) | null = null;
  setPlayDev(fn: (k: DevCard) => void): void {
    this.onPlayDev = fn;
  }

  /** Canvas-space point where cards for `who` should land. */
  anchorFor = (who: PlayerId | 'bank'): { x: number; y: number } | null => {
    // an empty hand takes no room, and phones have no own-player panel
    const boxes =
      who === 'bank' ? [this.bank] : [this.panels[who], this.hand, this.me, this.status];
    const r = boxes.map((e) => e?.getBoundingClientRect()).find((b) => b && b.width > 0);
    if (!r) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  insets = (): { top: number; right: number; bottom: number; left: number } => {
    const boxes = [this.opp.parentElement ?? this.opp];
    // a sea map fills the phone's width, so it must also stay clear of the tools row
    if (this.sea && window.innerWidth <= 700)
      boxes.push(this.turnBox.parentElement ?? this.turnBox, this.bank);
    const top = Math.max(...boxes.map((e) => e.getBoundingClientRect().bottom)) + 4;
    // the choice panel and the hand warning sit above the status line when shown
    const tops = [this.status.parentElement ?? this.status, this.boonWarn, this.choiceBox]
      .map((e) => e.getBoundingClientRect())
      .filter((r) => r.height > 0)
      .map((r) => r.top);
    const bottom = window.innerHeight - Math.min(...tops) + 4;
    return { top, right: 0, bottom, left: 0 };
  };
}
