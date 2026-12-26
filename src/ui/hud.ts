/**
 * Everything around the board of the bot game. It is built once and then only changes its values; it
 * shows the model it is given and reports what was pressed. No rules here.
 *
 * Where a part sits is hud.css, and where a panel sits and how it starts is panels.ts. The board
 * takes the free sea that `.hud-room` marks, so no part ever needs to know about another.
 */
import {
  ACTIVATE_COST,
  BUILD_COSTS,
  KNIGHT_COST,
  RAMPART_COST,
  type DevCard,
  type Hand,
  type PlayerId,
} from '../engine';
import type { Moment } from '../render/moment';
import { tilesFor, type TileId } from './actions';
import { button, h, keyed } from './dom';
import {
  choiceStrip,
  raidPanel,
  tracksPanel,
  type ChoiceStrip,
  type ExpHandlers,
} from './expansion';
import { HandView } from './hand';
import { playerName, t, trackName, type Key } from './i18n';
import { icon } from './icons';
import type { HudHandlers, HudModel, PlayerPanel } from './model';
import { Moments } from './moments';
import { PanelSet, panelHead, peek, type PanelId, type PanelStore, type Slot } from './panels';
import {
  die,
  eventDie,
  explain,
  guarded,
  iconButton,
  price,
  seal,
  seatVars,
  toaster,
  tools,
} from './parts';
import { awards, playerChip, type PlayerChip } from './players';
import { buildTile, type Tile } from './tiles';

import './hud.css';

/** Remembers the panels that were folded; the numbers are how older versions wrote them. */
const FOLDED: PanelStore = {
  load() {
    try {
      const saved = localStorage.getItem('harborfall.hiddenPanels') ?? '';
      return saved
        .split(',')
        .map((x) => ({ '2': 'tracks', '3': 'raid' })[x] ?? x)
        .join(',');
    } catch {
      return '';
    }
  },
  save(folded) {
    try {
      localStorage.setItem('harborfall.hiddenPanels', folded);
    } catch {
      // private mode: the panels start as usual next time
    }
  },
};

const bill = (label: string, cost: Hand): HTMLElement =>
  h('li', {}, h('span', { text: label }), price(cost));

/** Says that the hand holds more special cards than it may, or null. */
const overLimit = ({ x }: HudModel): string | null =>
  x && x.boons.length > x.boonLimit
    ? t('x.boonOver', { n: x.boons.length, max: x.boonLimit })
    : null;

type Side = 'left' | 'right';

export class Hud {
  readonly root = h('div', { cls: 'hud' });
  private readonly room = h('div', { cls: 'hud-room', attrs: { 'aria-hidden': 'true' } });
  private readonly opp = h('header', {
    cls: 'hud-opp',
    attrs: { role: 'group', 'aria-label': t('hud.playersLabel') },
  });
  private readonly turn = h('p', { cls: 'hud-turn panel' });
  private readonly bar: HTMLElement;
  private readonly sides: Readonly<Record<Side, HTMLElement>>;
  private readonly status = h('p', { cls: 'hud-status panel', attrs: { role: 'status' } });
  private readonly warnText = h('span');
  private readonly warn: HTMLElement;
  private readonly discard: HTMLButtonElement;
  private readonly arm: HTMLButtonElement;
  private readonly fit: HTMLButtonElement;
  private readonly band: HTMLElement;
  private readonly me = h('button', { cls: 'hud-me', attrs: { type: 'button' } });
  private readonly points = h('b', { cls: 'vp' });
  private readonly goal = h('small');
  private readonly medals = h('span', { cls: 'medals' });
  private readonly dice = h('div', { cls: 'dice' });
  private readonly actions = h('div', {
    cls: 'hud-actions',
    attrs: { role: 'group', 'aria-label': t('hud.actionsLabel') },
  });
  private readonly main: Readonly<Record<'roll' | 'endTurn', HTMLButtonElement>>;
  private readonly logList = h('ol', { cls: 'log-list' });
  private readonly logOpener: HTMLButtonElement;
  private readonly score = h('ul', { cls: 'rows score' });
  private readonly total = h('b', { cls: 'total' });
  private readonly pieces = h('p', { cls: 'hint' });
  private readonly costs = h('ul', { cls: 'rows' });
  private readonly live = h('div', {
    cls: 'sr-only',
    attrs: { 'aria-live': 'polite', role: 'status' },
  });
  private readonly dev = h('pre', { cls: 'hud-dev', attrs: { 'aria-hidden': 'true' } });
  private readonly news = toaster();
  private readonly hand: HandView;
  private readonly choice: ChoiceStrip;
  /** The raiders and the city tracks: only the expansion has them, and only it loads their art. */
  private city: {
    readonly raid: ReturnType<typeof raidPanel>;
    readonly tracks: ReturnType<typeof tracksPanel>;
  } | null = null;
  private readonly panels = new PanelSet((id) => id === null && this.place(), FOLDED);
  private readonly els = new Map<PanelId, HTMLElement>();
  private readonly moments = new Moments((who) => this.anchorFor(who));
  /** Points last shown per seat, to notice when someone scores. */
  private readonly shownVp = new Map<PlayerId, number>();
  private chips = new Map<PlayerId, PlayerChip>();
  private tiles: Tile[] = [];
  private x: ExpHandlers | null = null;
  private playDev: ((k: DevCard) => void) | null = null;
  private sea = false;
  private logged = -1;
  private rolled = '';

  constructor(
    host: HTMLElement,
    private readonly on: HudHandlers,
  ) {
    const say = (why: string) => this.toast(why);
    this.choice = choiceStrip({
      choose: (key) => this.x?.choose(key),
      done: () => this.x?.done(),
      cancel: () => this.x?.cancel(),
    });
    this.hand = new HandView({
      playDev: (id) => this.playDev?.(id),
      playBoon: (id) => this.x?.boon(id),
      say,
    });

    this.discard = button(t('x.discardBoon'), () => this.x?.discardBoon(), 'btn small', {
      attrs: { 'data-act': 'x-discardBoon' },
    });
    this.warn = h(
      'p',
      { cls: 'boon-warn panel', attrs: { role: 'status' } },
      this.warnText,
      this.discard,
    );
    this.arm = button(t('hud.armedOk'), on.confirmSpot, 'btn primary arm-btn', {
      attrs: { 'data-act': 'confirm-spot' },
    });
    this.fit = button(t('hud.wholeMap'), on.wholeMap, 'btn small fit-btn', {
      attrs: { 'data-act': 'whole-map', title: t('hud.wholeMap') },
    });
    this.fit.replaceChildren(icon('expand'), h('span', { text: t('hud.wholeMap') }));
    for (const e of [this.warn, this.arm, this.fit]) e.hidden = true;

    const main = (id: 'roll' | 'endTurn', run: () => void) =>
      h('button', {
        cls: 'btn primary main',
        text: t(`hud.${id}`),
        attrs: { type: 'button', 'data-act': id },
        on: { click: guarded(run, say) },
      });
    this.main = { roll: main('roll', on.roll), endTurn: main('endTurn', on.endTurn) };

    this.logOpener = iconButton('log', t('hud.logTitle'), () => undefined, {
      cls: 'small log-btn',
    });
    this.band = h('div', { cls: 'hud-band' }, this.logOpener, this.warn, this.arm, this.status);
    this.bar = h(
      'div',
      { cls: 'hud-tools' },
      this.turn,
      tools({ home: on.home, help: on.help, settings: on.settings }),
    );
    this.sides = {
      left: h('div', { cls: 'hud-side left' }, this.bar),
      right: h('div', { cls: 'hud-side right' }, this.opp),
    };
    const log = this.logPanel();
    const costs = this.costsPanel();
    this.root.append(
      this.room,
      h('div', { cls: 'hud-top' }, this.sides.right, this.sides.left),
      h(
        'footer',
        { cls: 'hud-bottom' },
        this.band,
        this.fit,
        this.choice.el,
        this.me,
        this.hand.el,
        this.actions,
        this.dice,
        h('div', { cls: 'hud-main' }, this.main.roll, this.main.endTurn),
      ),
      this.hand.reader,
      this.live,
      this.news.el,
      this.dev,
      this.moments.root,
    );
    host.append(this.root);
    // hosts have no size before they are on the page, and the first look depends on the window
    this.panel('log', log.el, log.opener, this.logOpener);
    this.panel('costs', costs, this.me);
    this.place();
  }

  // ---------- parts ----------
  private panel(id: PanelId, el: HTMLElement, ...openers: HTMLElement[]): void {
    this.els.set(id, el);
    this.root.append(el);
    this.panels.add(id, el, ...openers);
  }

  /** Puts every panel in the column its slot names; the other slots are places over the board. */
  private place(): void {
    const nth = (slot: Slot) => Number(slot.at(-1)) || 0;
    const all = [...this.els].map(([id, el]) => ({ el, slot: this.panels.slot(id) }));
    for (const { el, slot } of all.sort((a, b) => nth(a.slot) - nth(b.slot))) {
      const home = slot.startsWith('right')
        ? this.sides.right
        : slot.startsWith('left') || slot.startsWith('row')
          ? this.sides.left
          : this.root;
      home.append(el);
    }
  }

  private cityPanels(): NonNullable<Hud['city']> {
    const raid = raidPanel(() => this.panels.toggle('raid'));
    const tracks = tracksPanel(
      { improve: (k) => this.x?.improve(k) },
      () => this.panels.toggle('tracks'),
      (why) => this.toast(why),
    );
    this.panel('raid', raid.el, raid.opener);
    this.panel('tracks', tracks.el, tracks.opener);
    this.place();
    return { raid, tracks };
  }

  private logPanel(): { readonly el: HTMLElement; readonly opener: HTMLElement } {
    const opener = peek(t('hud.logTitle'));
    const shut = iconButton('close', t('dlg.close'), () => this.panels.toggle('log'), {
      cls: 'small shut',
    });
    const el = h(
      'aside',
      { cls: 'hud-log', attrs: { 'aria-label': t('hud.logTitle'), id: 'hud-log' } },
      panelHead(t('hud.logTitle'), shut),
      icon('log'),
      this.logList,
      opener,
    );
    return { el, opener };
  }

  /** The viewer's points by where they come from, the pieces left, and what everything costs. */
  private costsPanel(): HTMLElement {
    const shut = iconButton('close', t('dlg.close'), () => this.panels.toggle('costs'), {
      cls: 'small shut',
    });
    this.me.append(seal(0), this.points, this.goal, this.medals);
    return h(
      'aside',
      { cls: 'hud-costs solid', attrs: { 'aria-label': t('score.title'), id: 'hud-costs' } },
      panelHead(t('score.title'), shut, this.total),
      this.score,
      this.pieces,
      h('h3', { text: t('hud.costsTitle') }),
      this.costs,
    );
  }

  // ---------- messages ----------
  /** Short message for refused actions and for news. */
  toast(text: string, tone: 'error' | 'info' = 'error'): void {
    this.news.say(text, tone);
  }

  /** Spoken text for screen readers (board focus, prompts). */
  announce(text: string): void {
    this.live.textContent = text;
  }

  /** Answers a beat of the board's playback; `viewer` is the person at the screen, if any. */
  moment(m: Moment, viewer: PlayerId | null): void {
    if (m.kind === 'roll' || m.kind === 'landed') {
      // the panel must not give the result away while the dice are still in the air
      this.dice.classList.toggle('rolling', m.kind === 'roll');
      if (m.kind === 'roll') this.moments.quiet();
      if (m.kind === 'landed') this.moments.pop(this.dice);
    } else if (m.kind === 'turn') {
      this.moments.pulse(m.player);
      if (m.player === viewer)
        this.moments.banner({ seat: m.player, sign: 'anchor', title: t('fx.yourTurn') });
      else this.moments.quiet();
    } else if (m.kind === 'played') {
      // the viewer's own card already rose out of the hand
      if (m.player !== viewer) this.moments.played(m.player, m.card);
    } else if (m.kind === 'arrive') {
      this.moments.pulse(m.who);
      if (m.who === viewer) {
        this.moments.pop(this.hand.goods);
        this.hand.arrived();
      }
    } else if (m.kind === 'route' || m.kind === 'army') {
      const army = m.kind === 'army';
      const title = t(army ? 'hud.largest' : this.sea ? 'hud.longestRoute' : 'hud.longest');
      const who = t('fx.award', { name: playerName(m.player) });
      this.moments.pulse(m.player);
      // the ribbon lets the light run along the road first
      this.moments.banner({
        seat: m.player,
        sign: army ? 'swords' : 'road',
        title,
        sub: who,
        ...(army ? {} : { wait: 'card' as const }),
      });
      this.announce(`${title}: ${who}`);
    }
  }

  /** The dice are thrown: nothing changes until they land, but nobody can throw them twice. */
  rolling(): void {
    for (const b of [this.main.roll, this.main.endTurn]) explain(b, t('table.rolling'));
  }

  /** Whatever was drawn has reached the hand. */
  arrived(): void {
    this.hand.arrived(true);
  }

  // ---------- values ----------
  update(m: HudModel): void {
    this.sea = m.sea !== undefined;
    this.root.classList.toggle('sea-mode', this.sea);
    this.root.classList.toggle('x-mode', m.x !== undefined);
    this.updatePlayers(m);
    if (this.status.textContent !== m.status) this.status.textContent = m.status;
    this.turn.textContent = t('hud.turn', { n: m.turn });
    // the turns are counted after the first settlements
    this.turn.hidden = m.turn === 0;
    this.hand.update(m);
    this.updateDice(m);
    this.updateActions(m);
    this.updateLog(m);
    this.updateX(m);
    this.dev.hidden = m.dev === null;
    this.dev.textContent = m.dev ?? '';
    for (const p of m.players) {
      const was = this.shownVp.get(p.id);
      this.shownVp.set(p.id, p.vp);
      if (was !== undefined && p.vp > was) this.moments.gain(p.id, p.vp - was);
    }
  }

  private updatePlayers(m: HudModel): void {
    keyed(
      this.opp,
      m.players.filter((p) => !p.you),
      (p) => String(p.id),
      (p) => {
        const chip = playerChip(p);
        this.chips.set(p.id, chip);
        return chip.el;
      },
      (_, p) => this.chips.get(p.id)?.update(p, this.sea),
    );
    const mine = m.players.find((p) => p.you);
    if (mine) this.updateMe(m, mine);
  }

  private updateMe(m: HudModel, mine: PlayerPanel): void {
    if (this.me.dataset['seat'] !== String(mine.id)) {
      this.me.dataset['seat'] = String(mine.id);
      this.me.querySelector('.seal')?.replaceWith(seal(mine.id));
      for (const [k, v] of Object.entries(seatVars(mine.id))) this.root.style.setProperty(k, v);
    }
    const goal = t('score.total', { n: mine.vp, max: m.target });
    this.points.textContent = String(mine.vp);
    this.goal.textContent = goal;
    this.total.textContent = goal;
    this.medals.replaceChildren(...awards(mine, this.sea));
    this.me.classList.toggle('active', mine.active);
    this.me.setAttribute('aria-label', `${playerName(mine.id)} (${t('hud.you')}). ${goal}`);
    this.score.replaceChildren(
      ...m.score.map((p) =>
        h(
          'li',
          { attrs: { 'data-score': p.key } },
          h('span', {
            text: t(p.key === 'longest' && !this.sea ? 'hud.longest' : `score.${p.key}`),
          }),
          h('b', { text: String(p.points) }),
        ),
      ),
    );
    this.pieces.textContent = t(m.sea ? 'hud.piecesSea' : 'hud.pieces', {
      r: mine.piecesLeft.road,
      h: m.sea?.shipsLeft ?? 0,
      s: mine.piecesLeft.settlement,
      c: mine.piecesLeft.city,
    });
    if (this.costs.childElementCount === 0) this.costs.append(...this.bills(m));
  }

  /** What this game sells; it does not change during a game. */
  private bills(m: HudModel): HTMLElement[] {
    const rows: readonly (readonly [Key, Hand, boolean])[] = [
      ['hud.costsRoad', BUILD_COSTS.road, true],
      ['hud.costsShip', BUILD_COSTS.ship, m.sea !== undefined],
      ['hud.costsSettlement', BUILD_COSTS.settlement, true],
      ['hud.costsCity', BUILD_COSTS.city, true],
      ['hud.costsDev', BUILD_COSTS.dev, !m.x],
      ['x.costKnight', KNIGHT_COST, m.x !== undefined],
      ['x.costActivate', ACTIVATE_COST, m.x !== undefined],
      ['x.costRampart', RAMPART_COST, m.x !== undefined],
    ];
    return rows.flatMap(([k, cost, sold]) => (sold ? [bill(t(k), cost)] : []));
  }

  private updateDice(m: HudModel): void {
    const omen = m.dice ? (m.x?.omen ?? null) : null;
    const key = JSON.stringify([m.dice, omen]);
    if (key === this.rolled) return;
    this.rolled = key;
    if (!m.dice) {
      this.dice.replaceChildren();
      this.dice.removeAttribute('role');
      this.dice.removeAttribute('aria-label');
      return;
    }
    const [a, b] = m.dice;
    this.dice.setAttribute('role', 'img');
    this.dice.setAttribute(
      'aria-label',
      [
        t('hud.dice', { a, b }),
        ...(omen === null
          ? []
          : [
              omen === 'sail' ? t('log.omen.sail') : t('log.omen.gate', { track: trackName(omen) }),
            ]),
      ].join('. '),
    );
    // in the expansion the red die decides who draws a special card
    this.dice.replaceChildren(
      die(a, m.x !== undefined),
      die(b),
      ...(omen === null ? [] : [eventDie(omen)]),
    );
  }

  private updateActions(m: HudModel): void {
    const ids = tilesFor(m);
    if (this.tiles.map((x) => x.id).join() !== ids.join()) {
      const seat = m.players.find((p) => p.you)?.id ?? 0;
      this.tiles = ids.map((id) =>
        buildTile(
          id,
          seat,
          () => this.press(id),
          (why) => this.toast(why),
        ),
      );
      this.actions.replaceChildren(...this.tiles.map((x) => x.el));
      this.actions.dataset['n'] = String(ids.length);
    }
    for (const tile of this.tiles) tile.update(m);
    // one place for the next step: the dice first, then the end of the turn
    const mine = m.players.find((p) => p.you)?.active ?? false;
    const now = mine && m.dice !== null ? 'endTurn' : 'roll';
    const other = now === 'roll' ? 'endTurn' : 'roll';
    const focused = document.activeElement === this.main[other];
    this.main[now].hidden = false;
    this.main[other].hidden = true;
    if (focused) this.main[now].focus();
    explain(this.main.roll, m.can.roll ? null : m.status);
    // too many special cards hold up the end of the turn, and the status does not say so
    explain(this.main.endTurn, m.can.endTurn ? null : (overLimit(m) ?? m.status));
  }

  private press(id: TileId): void {
    switch (id) {
      case 'buyDev':
        return this.on.buyDev();
      case 'trade':
        return this.on.trade();
      case 'moveShip':
        return this.on.moveShip();
      case 'x-knights':
        return this.x?.knights();
      case 'x-rampart':
        return this.x?.rampart();
      default:
        return this.on.mode(id);
    }
  }

  private updateLog(m: HudModel): void {
    if (m.log.length === this.logged) return;
    this.logged = m.log.length;
    this.root.classList.toggle('silent', m.log.length === 0);
    // newest first, so the small form shows what just happened
    const lines = m.log.map((text, i) => ({ text, i })).slice(-60);
    keyed(
      this.logList,
      lines.reverse(),
      (x) => String(x.i),
      (x) => h('li', { text: x.text }),
    );
    this.logList.scrollTop = 0;
  }

  private updateX(m: HudModel): void {
    const { x } = m;
    if (x) {
      this.city ??= this.cityPanels();
      this.city.raid.update(x);
      this.city.tracks.update(x, m.open ? null : m.status);
    }
    const n = x?.boons.length ?? 0;
    const limit = x?.boonLimit ?? Infinity;
    this.warn.hidden = n < limit;
    this.warn.classList.toggle('over', n > limit);
    this.warnText.textContent =
      n > limit ? (overLimit(m) ?? '') : n === limit ? t('x.boonFull', { max: limit }) : '';
    this.discard.hidden = !x?.can.discardBoon;
    const c = this.x ? (m.choice ?? null) : null;
    this.root.classList.toggle('choosing', c !== null);
    // an open question is the next step, not the end of the turn
    this.main.endTurn.classList.toggle('primary', c === null);
    // many answers need the room of the hand on a phone, and they show the same cards anyway
    this.root.classList.toggle('many', (c?.options.length ?? 0) > 5);
    this.choice.update(c);
    this.placeArm();
  }

  /** The confirm button stands beside the open question, or in the band when there is none. */
  private placeArm(): void {
    const home = this.choice.el.hidden || this.arm.hidden ? this.band : this.choice.foot;
    if (this.arm.parentElement !== home) home.prepend(this.arm);
  }

  /** Shows the confirm button while a finger-chosen spot waits. */
  setArmed(on: boolean): void {
    if (this.arm.hidden === !on) return;
    this.arm.hidden = !on;
    this.placeArm();
    this.root.classList.toggle('armed', on);
    if (on) this.announce(t('hud.armed'));
  }

  /** The camera left the fitted view: offer the way back. */
  setMoved(on: boolean): void {
    this.fit.hidden = !on;
  }

  setExpHandlers(on: ExpHandlers): void {
    this.x = on;
  }

  setPlayDev(fn: (k: DevCard) => void): void {
    this.playDev = fn;
  }

  // ---------- where things are ----------
  /** Canvas-space point where cards for `who` should land. */
  anchorFor = (who: PlayerId | 'bank'): { x: number; y: number } | null => {
    const boxes =
      who === 'bank' ? [this.turn, this.bar] : [this.chips.get(who)?.el, this.hand.goods, this.me];
    const r = boxes.map((e) => e?.getBoundingClientRect()).find((b) => b && b.width > 0);
    if (!r) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  /** The free sea in the middle, as distances from the edges of the window. */
  insets = (): { top: number; right: number; bottom: number; left: number } => {
    const r = this.room.getBoundingClientRect();
    return {
      top: r.top,
      right: window.innerWidth - r.right,
      bottom: window.innerHeight - r.bottom,
      left: r.left,
    };
  };

  destroy(): void {
    this.hand.close();
    this.panels.destroy();
    this.root.remove();
  }
}
