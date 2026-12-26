/**
 * Everything around the map of a table. It is built once and then only changes its values: it shows
 * the model it is given and reports what was pressed. Where a part stands is table.css; `.hud-room`
 * marks the sea left for the map.
 */
import type { PlayerId } from '../../engine';
import type { Moment } from '../../render/moment';
import type { RestingDie } from '../../render/scene';
import { button, h } from '../dom';
import { choiceStrip } from '../expansion';
import { t, trackName } from '../i18n';
import { icon, type IconId } from '../icons';
import { Moments } from '../moments';
import { PanelSet, type PanelId } from '../panels';
import { die, eventDie, explain, guarded, price, seal, seatVars, toaster, tools } from '../parts';
import { bookSheet } from './book';
import { cardWindow } from './cards';
import { fixPanel } from './fix';
import { setNumber } from './numbers';
import { resultsWindow } from './results';
import {
  growthSheet,
  logSheet,
  playerSheet,
  raidSheet,
  sailText,
  type Sheet,
  type TableKind,
} from './sheets';
import { place } from './strip';
import { tableTile, type TableTile } from './tiles';
import type { Extra, Results, TableHandlers, TableLook, TableModel, TableTileId } from './view';

import '../hud.css';
import './table.css';

/** From this step of seven on, the raiders are close enough to warn of them. */
const NEAR = 4;
/** Page pixels the window needs below the dice; with less it lies over them. */
const LEAST_WINDOW = 260;

const sideButton = (id: IconId, label: string, act: string): HTMLButtonElement =>
  h(
    'button',
    {
      cls: 'btn side-btn',
      aria: label,
      attrs: { type: 'button', 'data-act': act, title: label },
    },
    icon(id),
    h('span', { text: label }),
  );

export class TableHud {
  readonly root: HTMLElement;
  /** Ribbons and rising points: they are placed in window pixels, outside the enlarged interface. */
  private readonly moments: Moments;
  private readonly room = h('div', { cls: 'hud-room', attrs: { 'aria-hidden': 'true' } });
  private readonly news = toaster();
  private readonly live = h('div', {
    cls: 'sr-only',
    attrs: { 'aria-live': 'polite', role: 'status' },
  });
  // ---- the column of the player on turn ----
  private readonly turnSeal = h('span', { cls: 'badge-slot' });
  private readonly title = h('b', { cls: 'whose' });
  private readonly line = h('span', { cls: 'line' });
  private readonly note = h('small');
  private readonly pay = h('p', { cls: 'pay' });
  private readonly builders = h('div', { cls: 'builders', attrs: { role: 'group' } });
  private readonly win: HTMLButtonElement;
  private readonly status: HTMLElement;
  private readonly tiles = h('div', {
    cls: 'tiles',
    attrs: { role: 'group', 'aria-label': t('hud.actionsLabel') },
  });
  private readonly arm: HTMLButtonElement;
  private readonly choice: ReturnType<typeof choiceStrip>;
  private readonly fix: ReturnType<typeof fixPanel>;
  private readonly work: HTMLElement;
  // ---- the bottom ----
  private readonly near = h('div', { cls: 'places' });
  private readonly far = h('div', { cls: 'places opposite' });
  private readonly places: readonly ReturnType<typeof place>[];
  private readonly total = h('b', { cls: 'total' });
  private readonly dice = h('span', { cls: 'dice' });
  private readonly by = h('small', { cls: 'by' });
  /** The emblem of whoever threw, once the turn is over. */
  private readonly thrower = h('span', { cls: 'thrower' });
  private readonly result: HTMLButtonElement;
  private readonly main: HTMLButtonElement;
  // ---- the sides ----
  private readonly fit: HTMLButtonElement;
  private readonly badge = h('b', { cls: 'badge', attrs: { dir: 'ltr' } });
  private readonly side: Readonly<Partial<Record<Extra, HTMLButtonElement>>>;
  private readonly fold: HTMLButtonElement;
  private readonly panels: PanelSet;
  private readonly player: ReturnType<typeof playerSheet>;
  private readonly sheets: readonly Sheet[];
  private readonly window: ReturnType<typeof resultsWindow>;
  private readonly cards: ReturnType<typeof cardWindow>;
  private made: TableTile[] = [];
  private model: TableModel | null = null;
  private look: TableLook;
  private folded = false;
  private thrown = '';
  private faces = '';
  private paid = '';
  /** Whom the open window speaks to. */
  private reader: PlayerId = 0;

  constructor(
    host: HTMLElement,
    seats: readonly PlayerId[],
    private readonly kind: TableKind,
    look: TableLook,
    private readonly on: TableHandlers,
  ) {
    this.look = look;
    const say = (why: string) => this.toast(why);
    const name = (p: number) => this.model?.seats[p]?.name ?? '';
    this.win = button(t('table.win'), on.win, 'btn primary win-btn', {
      attrs: { 'data-act': 'tb-win' },
    });
    this.arm = button(t('hud.armedOk'), on.confirmSpot, 'btn primary arm-btn', {
      attrs: { 'data-act': 'confirm-spot' },
    });
    this.arm.hidden = true;
    this.status = h(
      'section',
      { cls: 'status panel', attrs: { role: 'status' } },
      h('span', { cls: 'turn-of' }, this.turnSeal, this.title),
      this.line,
      this.note,
      this.pay,
      this.builders,
      this.win,
    );
    this.choice = choiceStrip({ choose: on.choose, done: on.done, cancel: on.cancel });
    this.fix = fixPanel(on, say);
    this.work = h(
      'div',
      { cls: 'work' },
      this.status,
      this.arm,
      this.choice.el,
      this.fix.el,
      this.tiles,
    );
    this.places = seats.map((p) => place(p, kind, () => this.press(p)));
    this.result = h(
      'button',
      {
        cls: 'result',
        attrs: { type: 'button', 'data-act': 'tb-results', title: t('table.again') },
        on: { click: on.results },
      },
      this.total,
      this.dice,
      this.thrower,
      this.by,
    );
    this.main = h('button', {
      cls: 'btn primary main',
      attrs: { type: 'button' },
      on: { click: guarded(on.main, say) },
    });
    this.fit = button(t('hud.wholeMap'), on.wholeMap, 'btn small whole', {
      attrs: { 'data-act': 'whole-map' },
    });
    this.fit.hidden = true;

    const raid = sideButton('ship', t('hud.raiders'), 'tb-raid');
    raid.append(this.badge);
    const book = sideButton('book', t('table.book'), 'tb-book');
    book.dataset['sound'] = 'page';
    this.side = {
      ...(kind.expansion ? { raid } : {}),
      log: sideButton('log', t('table.log'), 'tb-log'),
      ...(kind.expansion ? { growth: sideButton('crown', t('table.growth'), 'tb-growth') } : {}),
      book,
    };
    this.fold = sideButton('expand', t('table.hidePanel'), 'tb-panel');
    this.fold.addEventListener('click', () => {
      this.folded = !this.folded;
      if (this.folded) this.panels.close();
      this.arrange();
      on.room();
    });

    this.panels = new PanelSet(() => {
      this.refresh();
      on.room();
    });
    const close = () => void this.panels.close();
    this.player = playerSheet(0, kind, { close, rename: on.rename, points: on.points });
    const sheets: readonly (readonly [PanelId, Sheet, HTMLButtonElement | undefined])[] = [
      ...(kind.expansion ? [['table-raid', raidSheet(close), this.side.raid] as const] : []),
      ['table-log', logSheet(close), this.side.log],
      ...(kind.expansion
        ? [['table-develop', growthSheet(on, close, say), this.side.growth] as const]
        : []),
      ['table-book', bookSheet(kind, on.notes, close), this.side.book],
      ['table-player', this.player, undefined],
    ];
    this.sheets = sheets.map(([, s]) => s);
    this.window = resultsWindow(name, () => this.closeResults());
    this.cards = cardWindow(name, { play: on.play, close: () => this.closeCards() }, say);

    this.root = h(
      'main',
      {
        cls: ['tb', kind.expansion && 'x', kind.sea && 'at-sea', seats.length > 4 && 'big']
          .filter(Boolean)
          .join(' '),
      },
      this.room,
      this.fit,
      tools({ home: on.home, help: on.help, settings: on.settings }),
      h('nav', { cls: 'side', aria: t('hud.panels') }, ...Object.values(this.side), this.fold),
      this.far,
      this.work,
      h('div', { cls: 'dock' }, this.near, this.result, this.main),
      ...this.sheets.map((s) => s.el),
      this.window.el,
      this.cards.el,
      this.live,
    );
    this.moments = new Moments((who) => this.anchorFor(who));
    host.append(this.root, this.moments.root, this.news.el);
    for (const [id, s, opener] of sheets) this.panels.add(id, s.el, ...(opener ? [opener] : []));
    this.arrange();
    document.addEventListener('keydown', this.onKey);
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape' || document.querySelector('.modal-backdrop:not(.leaving)')) return;
    if (this.closeCards()) return;
    if (!this.panels.close()) this.on.cancel();
  };

  // ---------- where people sit ----------
  /** Every second player sits across the table and reads from there. */
  across(p: PlayerId): boolean {
    return this.look.around && !this.folded && p % 2 === 1;
  }

  setLook(look: TableLook): void {
    this.look = look;
    this.arrange();
    this.on.room();
  }

  private readonly shows = (x: Extra): boolean => !this.look.hidden.includes(x);

  /** Which parts stand where. It changes only when somebody asks for it. */
  private arrange(): void {
    this.root.classList.toggle('around', this.look.around && !this.folded);
    this.root.classList.toggle('fold', this.folded);
    this.far.replaceChildren();
    this.near.replaceChildren();
    this.places.forEach((p, i) => (this.across(i as PlayerId) ? this.far : this.near).append(p.el));
    let any = false;
    for (const [id, b] of Object.entries(this.side)) {
      b.hidden = this.folded || !this.shows(id as Extra);
      any ||= !b.hidden;
    }
    this.root.classList.toggle('no-side', !any);
    const label = t(this.folded ? 'table.showPanel' : 'table.hideTools');
    (this.fold.lastElementChild as HTMLElement).textContent = label;
    this.fold.setAttribute('aria-label', label);
    this.fold.title = label;
    this.fold.setAttribute('aria-pressed', String(this.folded));
    this.refresh();
  }

  private refresh(): void {
    if (this.model) this.update(this.model);
  }

  // ---------- pressing ----------
  private press(p: PlayerId): void {
    if (this.on.seat(p)) return;
    const open = this.panels.look('table-player') === 'open';
    if (open && this.player.seat === p) return void this.panels.close();
    this.player.pick(p);
    this.panels.open('table-player');
    this.refresh();
  }

  /** Opens or closes the three tracks. */
  toggleGrowth(): void {
    this.panels.toggle('table-develop');
  }

  closeSheets(): void {
    this.panels.close();
  }

  // ---------- messages ----------
  toast(text: string, tone: 'error' | 'info' = 'error'): void {
    this.news.say(text, tone);
  }

  announce(text: string): void {
    this.live.textContent = text;
  }

  /** Shows the confirm button while a spot chosen by a finger waits. */
  setArmed(on: boolean): void {
    this.arm.hidden = !on;
    this.root.classList.toggle('armed', on);
    if (on) this.announce(t('hud.armed'));
  }

  setMoved(on: boolean): void {
    this.fit.hidden = !on;
  }

  /** The dice are in the air: nothing may tell the result, and nobody throws twice. */
  rolling(): void {
    explain(this.main, t('table.rolling'));
    for (const x of this.made) explain(x.el, t('table.rolling'));
    this.result.classList.add('rolling');
    // whoever throws has picked them up
    this.dice.classList.add('rolling');
  }

  /**
   * Where the dice come to rest: in the upper half of the free sea as the reader sees it, so that the
   * window about them opens below and hides neither the dice nor the total over them.
   */
  diceSpot(room: { readonly above: number; readonly below: number }): { x: number; y: number } {
    const r = this.room.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = this.across(this.model?.current ?? 0)
      ? Math.max(r.top + r.height / 2, r.bottom - room.above)
      : Math.min(r.top + r.height / 2, r.top + room.above);
    return { x, y };
  }

  /** The dice lie at their place, however the last throw ended. */
  diceHome(): void {
    this.dice.classList.remove('rolling');
    for (const d of this.dice.children) (d as HTMLElement).removeAttribute('style');
  }

  /** The dice go from where they came to rest on the map to their place beside the total. */
  carryDice = (from: readonly RestingDie[]): ((k: number) => void) | null => {
    const row = this.dice.getBoundingClientRect();
    if (row.width === 0) return (this.diceHome(), null);
    // the bar is zoomed on a big screen and turned for whoever sits across: its pixels are not the page's
    const px =
      (row.width / this.dice.offsetWidth) * (this.root.classList.contains('turned') ? -1 : 1);
    const ways = [...this.dice.children].flatMap((el, i) => {
      const f = from[i];
      const home = this.middle(el);
      const size = el.getBoundingClientRect().width;
      return f
        ? [
            {
              el: el as HTMLElement,
              x: (f.x - home.x) / px,
              y: (f.y - home.y) / px,
              by: f.size / size,
            },
          ]
        : [];
    });
    this.dice.classList.remove('rolling');
    return (k) => {
      if (k >= 1) return this.diceHome();
      for (const w of ways) {
        w.el.style.translate = `${w.x * (1 - k)}px ${w.y * (1 - k)}px`;
        w.el.style.scale = String(w.by + (1 - w.by) * k);
      }
    };
  };

  moment(m: Moment): void {
    const flip = this.across(this.model?.actor ?? 0);
    const name = (p: PlayerId) => this.model?.seats[p]?.name ?? '';
    switch (m.kind) {
      case 'roll':
        this.moments.quiet();
        break;
      case 'landed':
        this.result.classList.remove('rolling');
        this.moments.pop(this.total);
        break;
      case 'arrive':
        this.moments.pulse(m.who);
        break;
      case 'turn':
        this.moments.banner({
          seat: m.player,
          sign: 'anchor',
          title: t('table.turn', { name: name(m.player) }),
          wait: 'slide',
          flip: this.across(m.player),
        });
        break;
      case 'route':
      case 'army':
        this.moments.banner({
          seat: m.player,
          sign: m.kind === 'army' ? 'swords' : 'bridge',
          title: t(
            m.kind === 'army' ? 'hud.largest' : this.kind.sea ? 'hud.longestRoute' : 'hud.longest',
          ),
          sub: t('fx.award', { name: name(m.player) }),
          wait: 'card',
          flip,
        });
        break;
      case 'played':
        break;
    }
  }

  // ---------- the window ----------
  /** `dice` is the height the dice take on the map while they lie there. */
  showResults(r: Results, dice: { readonly above: number; readonly below: number } | null): void {
    const far = this.across(r.by);
    this.panels.close();
    this.closeCards();
    this.moments.quiet();
    this.reader = r.by;
    // the dice and their total keep their place on the map; a low screen has none to spare
    const free = this.room.getBoundingClientRect();
    const taken = dice ? dice.above + dice.below : 0;
    const beside = dice !== null && free.height - taken > LEAST_WINDOW;
    this.window.show(r, beside);
    this.calm();
    const { style } = this.window.el;
    const edge = far ? window.innerHeight - free.bottom : free.top;
    style.setProperty('--dice-room', beside ? `${taken + edge}px` : '');
    this.window.el.classList.toggle('flip', far);
    this.root.classList.add('telling');
  }

  closeResults(): void {
    if (!this.telling) return;
    const had = this.window.el.contains(document.activeElement);
    this.window.hide();
    this.calm();
    this.root.classList.remove('telling');
    if (had) this.main.focus({ preventScroll: true });
    this.on.told();
  }

  // ---------- playing a real card ----------
  /** Opens the window to find a card in, or closes it. */
  toggleCards(): void {
    if (this.closeCards()) return;
    this.closeResults();
    this.panels.close();
    const m = this.model;
    if (!m) return;
    this.cards.show(
      this.on.cards(),
      m.current,
      m.seats.map((s) => s.id),
    );
    this.cards.el.classList.toggle('flip', this.across(m.current));
    this.calm();
  }

  closeCards(): boolean {
    const was = !this.cards.el.hidden;
    this.cards.hide();
    this.calm();
    return was;
  }

  /** An open window holds the next step, so the button at the edge gives up its brass. */
  private calm(): void {
    this.main.classList.toggle('primary', !this.telling && this.cards.el.hidden === true);
  }

  get telling(): boolean {
    return !this.window.el.hidden;
  }

  // ---------- values ----------
  update(m: TableModel): void {
    const was = this.model;
    this.model = m;
    const seat = m.actor;
    const far = this.across(seat);
    this.root.classList.toggle('turned', far);
    this.root.classList.toggle('fixing', m.fix !== null);
    this.root.classList.toggle('setting', m.setup);
    for (const [k, v] of Object.entries(seatVars(seat))) this.root.style.setProperty(k, v);

    // ---- the strip ----
    const picked = m.fix
      ? m.fix.seat
      : this.panels.look('table-player') === 'open'
        ? this.player.seat
        : null;
    const [from, to] = [this.places[was?.current ?? -1], this.places[m.current]];
    const start = from?.el.getBoundingClientRect();
    m.seats.forEach((s, i) => {
      const p = this.places[i];
      p?.update(s, {
        current: s.id === m.current,
        picked: s.id === picked,
        badges: this.shows('badges'),
      });
      const more = s.points - (was?.seats[i]?.points ?? s.points);
      if (!p || more === 0) return;
      this.moments.pop(p.score);
      if (more > 0) this.moments.rise(this.middle(p.score), more, this.across(s.id));
    });
    if (was && was.current !== m.current && start && to)
      this.moments.handOver(start, to.el.getBoundingClientRect());

    this.updateStatus(m, was);
    this.updateTiles(m);
    this.updateThrow(m);
    this.choice.update(m.fix ? null : m.choice);
    this.fix.update(m.fix, m.seats[m.fix?.seat ?? 0]?.name ?? '', m.undo);

    // ---- the one next step ----
    this.main.hidden = m.main === null;
    if (m.main) {
      const label = t(m.main.id === 'roll' ? 'table.roll' : 'hud.endTurn');
      this.main.textContent = label;
      this.main.setAttribute('aria-label', label);
      this.main.dataset['act'] = m.main.id === 'roll' ? 'tb-roll' : 'tb-next';
      explain(this.main, m.main.why);
    }

    if (m.raid) {
      this.badge.textContent = `${m.raid.step}/7`;
      // weak knights are no news while the ship is still far out
      this.side.raid?.classList.toggle(
        'danger',
        m.raid.step >= NEAR && m.raid.defense < m.raid.strength,
      );
      this.side.raid?.setAttribute('aria-label', `${t('hud.raiders')}: ${sailText(m.raid.step)}`);
    }
    for (const s of this.sheets) {
      s.update(m);
      s.el.classList.toggle('flip', s === this.player ? this.across(this.player.seat) : far);
    }
    if (this.telling) this.window.el.classList.toggle('flip', this.across(this.reader));
  }

  private updateStatus(m: TableModel, was: TableModel | null): void {
    // whoever hid the tag still hears that somebody can win, and who may build
    this.status.hidden = m.fix !== null || (!this.shows('status') && !m.win && !m.setup);
    if (was?.actor !== m.actor) this.turnSeal.replaceChildren(seal(m.actor));
    if (this.title.textContent !== m.title) {
      this.title.textContent = m.title;
      if (was) this.moments.slip(this.title);
    }
    if (this.line.textContent !== m.line) this.line.textContent = m.line;
    this.line.hidden = m.line === '' || m.choice !== null;
    this.note.textContent = m.note;
    this.note.hidden = m.note === '';
    const paid = JSON.stringify(m.pay);
    if (paid !== this.paid) {
      this.paid = paid;
      this.pay.replaceChildren(
        ...(m.pay
          ? [
              h('b', {
                text: m.pay.name === '' ? t('table.pay') : t('table.payBy', { name: m.pay.name }),
              }),
              price(m.pay.cards),
            ]
          : []),
      );
      if (m.pay && was) this.moments.slip(this.pay);
    }
    this.pay.hidden = m.pay === null;
    this.builders.hidden = m.builders.length === 0;
    this.builders.setAttribute('aria-label', t('table.builders'));
    this.builders.replaceChildren(
      ...(m.builders.length === 0 ? [] : [h('small', { text: t('table.builders') })]),
      ...m.builders.map((b) =>
        h(
          'button',
          {
            cls: 'builder',
            aria: m.seats[b.id]?.name ?? '',
            attrs: {
              type: 'button',
              'data-act': `tb-builder-${b.id}`,
              'aria-pressed': String(b.on),
              title: m.seats[b.id]?.name ?? '',
            },
            on: { click: () => this.on.builder(b.id) },
          },
          seal(b.id),
        ),
      ),
    );
    this.win.hidden = !m.win;
  }

  private updateTiles(m: TableModel): void {
    const ids = m.tiles.map((x) => x.id);
    if (this.made.map((x) => x.id).join() !== ids.join()) {
      this.made = ids.map((id: TableTileId) =>
        tableTile(
          id,
          () => this.on.tile(id),
          (why) => this.toast(why),
        ),
      );
      this.tiles.replaceChildren(...this.made.map((x) => x.el));
      this.tiles.dataset['n'] = String(ids.length);
    }
    this.made.forEach((x, i) => x.update(m.tiles[i] as TableModel['tiles'][number], m.actor));
    this.tiles.hidden = m.fix !== null || m.choice !== null;
  }

  private updateThrow(m: TableModel): void {
    const r = m.thrown;
    const key = JSON.stringify(r);
    this.result.hidden = r === null;
    if (key === this.thrown || r === null) return;
    this.thrown = key;
    const [a, b] = r.dice;
    const who = t('table.lastRoll', { name: m.seats[r.by]?.name ?? '' });
    setNumber(this.total, a + b);
    const faces = [a, b, r.omen].join();
    // dice on their way home are not swapped for others that show the same
    if (faces !== this.faces) {
      this.faces = faces;
      this.dice.replaceChildren(
        die(a, this.kind.expansion),
        die(b),
        ...(r.omen === null ? [] : [eventDie(r.omen)]),
      );
    }
    this.result.classList.toggle('old', !r.now);
    this.by.textContent = r.now ? '' : who;
    this.thrower.replaceChildren(...(r.now ? [] : [seal(r.by)]));
    this.result.setAttribute(
      'aria-label',
      [
        ...(r.now ? [] : [who]),
        t('table.rolled', { n: a + b }),
        t('hud.dice', { a, b }),
        ...(r.omen === null
          ? []
          : [
              r.omen === 'sail'
                ? t('log.omen.sail')
                : t('log.omen.gate', { track: trackName(r.omen) }),
            ]),
        t('table.again'),
      ].join('. '),
    );
  }

  // ---------- where things are ----------
  private readonly middle = (el: Element): { x: number; y: number } => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  anchorFor = (who: PlayerId | 'bank'): { x: number; y: number } | null => {
    const el = who === 'bank' ? this.root.querySelector('.util') : this.places[who]?.el;
    return el ? this.middle(el) : null;
  };

  /** The free sea, as distances from the edges of the window. */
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
    document.removeEventListener('keydown', this.onKey);
    this.panels.destroy();
    this.root.remove();
    this.moments.root.remove();
    this.news.el.remove();
  }
}
