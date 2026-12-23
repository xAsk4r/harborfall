import {
  COMMODITIES,
  RESOURCES,
  type CommodityHand,
  type Hand,
  type PlayerId,
  type Resource,
} from '../engine';
import { DEFAULT_THEME } from '../render/theme';
import { confetti } from './confetti';
import { button, clear, h } from './dom';
import { fmtHand, playerName, resName, t } from './i18n';
import type { Settings } from './model';
import { Modal, resChip, stepper, sumHand, zeroHand } from './modal';

// ---------- discard ----------
export interface DiscardModel {
  readonly owed: number;
  readonly hand: Hand;
  /** Other card choices (give or take cards) reuse this dialog with their own words. */
  readonly title?: string;
  readonly help?: string;
  readonly confirm?: string;
  /** Expansion: commodity cards count toward the discard too. */
  readonly commodities?: CommodityHand;
  /** True when the engine lists exactly this discard as legal. */
  readonly isLegal: (cards: Hand, commodities: CommodityHand) => boolean;
  readonly onConfirm: (cards: Hand, commodities: CommodityHand) => void;
}

export function discardDialog(m: DiscardModel): Modal {
  const modal = new Modal(m.title ?? t('discard.title', { n: m.owed }));
  let pick = zeroHand();
  let com: CommodityHand = { fabric: 0, ingot: 0, scroll: 0 };
  const total = () => sumHand(pick) + COMMODITIES.reduce((n, c) => n + com[c], 0);
  const render = () => {
    clear(modal.body);
    clear(modal.footer);
    modal.body.append(h('p', { text: m.help ?? t('discard.help') }));
    for (const r of RESOURCES) {
      if (m.hand[r] === 0) continue;
      modal.body.append(
        stepper(r, pick[r], m.hand[r], (n) => {
          pick = { ...pick, [r]: n };
          render();
          modal.body.querySelector<HTMLElement>(`[data-res="${r}"] button:last-of-type`)?.focus();
        }),
      );
    }
    for (const c of COMMODITIES) {
      const held = m.commodities?.[c] ?? 0;
      if (held === 0) continue;
      modal.body.append(
        stepper(c, com[c], held, (n) => {
          com = { ...com, [c]: n };
          render();
          modal.body.querySelector<HTMLElement>(`[data-res="${c}"] button:last-of-type`)?.focus();
        }),
      );
    }
    modal.body.append(
      h('p', {
        cls: 'count',
        text: t('discard.count', { a: total(), b: m.owed }),
        attrs: { role: 'status' },
      }),
    );
    const ok = button(
      m.confirm ?? t('discard.confirm'),
      () => m.onConfirm(pick, com),
      'btn primary',
      {
        attrs: { 'data-act': 'discard-confirm' },
      },
    );
    ok.disabled = !m.isLegal(pick, com);
    modal.footer.append(ok);
  };
  render();
  return modal;
}

// ---------- steal ----------
export function stealDialog(
  victims: readonly { id: PlayerId; cards: number }[],
  onPick: (id: PlayerId) => void,
  byPirate = false,
): Modal {
  const modal = new Modal(t('steal.title'));
  modal.body.append(h('p', { text: t(byPirate ? 'steal.helpPirate' : 'steal.help') }));
  for (const v of victims) {
    modal.body.append(
      button(
        t('steal.victim', { name: playerName(v.id), n: v.cards }),
        () => onPick(v.id),
        'btn wide',
        { attrs: { 'data-act': `steal-${v.id}` } },
      ),
    );
  }
  return modal;
}

// ---------- monopoly / year of plenty ----------
export function monopolyDialog(onPick: (r: Resource) => void, onClose: () => void): Modal {
  const modal = new Modal(t('monopoly.title'), { closable: true, onClose });
  modal.body.append(h('p', { text: t('monopoly.help') }));
  const row = h('div', { cls: 'res-row' });
  for (const r of RESOURCES) {
    row.append(
      h(
        'button',
        {
          cls: 'btn resbtn',
          aria: resName(r),
          attrs: { type: 'button', 'data-res': r, 'data-act': `monopoly-${r}` },
          on: { click: () => onPick(r) },
        },
        resChip(r),
        resName(r),
      ),
    );
  }
  modal.body.append(row);
  return modal;
}

export function plentyDialog(
  isLegal: (pair: [Resource, Resource]) => boolean,
  onConfirm: (pair: [Resource, Resource]) => void,
  onClose: () => void,
): Modal {
  const modal = new Modal(t('plenty.title'), { closable: true, onClose });
  const picks: Resource[] = [];
  const render = () => {
    clear(modal.body);
    clear(modal.footer);
    modal.body.append(h('p', { text: t('plenty.help', { a: picks.length }) }));
    const row = h('div', { cls: 'res-row' });
    for (const r of RESOURCES) {
      row.append(
        h(
          'button',
          {
            cls: 'btn resbtn',
            aria: resName(r),
            attrs: { type: 'button', 'data-res': r, 'data-act': `plenty-${r}` },
            on: {
              click: () => {
                if (picks.length < 2) picks.push(r);
                render();
              },
            },
          },
          resChip(r),
          resName(r),
        ),
      );
    }
    modal.body.append(row, h('p', { cls: 'count', text: picks.map(resName).join(t('log.sep')) }));
    const pair = picks.length === 2 ? ([picks[0], picks[1]] as [Resource, Resource]) : null;
    const ok = button(t('plenty.confirm'), () => pair && onConfirm(pair), 'btn primary', {
      attrs: { 'data-act': 'plenty-confirm' },
    });
    ok.disabled = pair === null || !isLegal(pair);
    const reset = button(t('dlg.cancel'), () => {
      picks.length = 0;
      render();
    });
    modal.footer.append(ok, reset);
  };
  render();
  return modal;
}

// ---------- trade ----------
const COMS = ['fabric', 'ingot', 'scroll'] as const;
const zeroCom = (): CommodityHand => ({ fabric: 0, ingot: 0, scroll: 0 });

export interface TradeModel {
  readonly hand: Hand;
  /** The viewer's commodity cards; absent in a base game. */
  readonly commodities?: CommodityHand;
  /** Bank/harbor swaps the engine lists as legal, with the price for each give. */
  readonly bank: {
    readonly options: readonly { give: Resource; receive: Resource }[];
    readonly ratio: Readonly<Record<Resource, number>>;
  };
  /** Open offer made by the human, if any. */
  readonly offer: null | {
    readonly give: Hand;
    readonly want: Hand;
    readonly giveCom?: CommodityHand | undefined;
    readonly wantCom?: CommodityHand | undefined;
    readonly countered: boolean;
    readonly answers: readonly { id: PlayerId; answer: 'accept' | 'reject' | null }[];
    readonly confirmable: readonly PlayerId[];
  };
}

export interface TradeHandlers {
  bank(give: Resource, receive: Resource): void;
  /** Returns an Arabic error message when the engine refused the offer. */
  propose(give: Hand, want: Hand, giveCom: CommodityHand, wantCom: CommodityHand): string | null;
  confirm(partner: PlayerId): void;
  cancel(): void;
}

export class TradeDialog {
  readonly modal: Modal;
  private model: TradeModel;
  private tab: 'bank' | 'players' = 'bank';
  private bankGive: Resource | null = null;
  private bankGet: Resource | null = null;
  private give = zeroHand();
  private want = zeroHand();
  private giveCom = zeroCom();
  private wantCom = zeroCom();
  private error = '';

  constructor(
    model: TradeModel,
    private readonly cb: TradeHandlers,
    onClose: () => void,
  ) {
    this.model = model;
    this.modal = new Modal(t('trade.title'), { closable: true, onClose, cls: 'wide' });
    this.render();
  }

  update(model: TradeModel): void {
    this.model = model;
    this.render();
  }

  private render(): void {
    const { modal, model } = this;
    const focus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement.dataset['focusKey']
        : undefined;
    clear(modal.body);
    clear(modal.footer);
    if (model.offer) {
      this.renderOffer(model.offer);
      return;
    }
    const tabs = h('div', { cls: 'tabs', attrs: { role: 'tablist' } });
    for (const [id, label] of [
      ['bank', t('trade.tabBank')],
      ['players', t('trade.tabPlayers')],
    ] as const) {
      tabs.append(
        h('button', {
          cls: `tab${this.tab === id ? ' on' : ''}`,
          text: label,
          aria: label,
          attrs: {
            type: 'button',
            role: 'tab',
            'aria-selected': String(this.tab === id),
            'data-tab': id,
          },
          on: {
            click: () => {
              this.tab = id;
              this.error = '';
              this.render();
            },
          },
        }),
      );
    }
    modal.body.append(tabs);
    if (this.tab === 'bank') this.renderBank();
    else this.renderPlayers();
    if (this.error)
      modal.body.append(h('p', { cls: 'error', text: this.error, attrs: { role: 'alert' } }));
    if (focus) modal.el.querySelector<HTMLElement>(`[data-focus-key="${focus}"]`)?.focus();
  }

  private renderBank(): void {
    const { modal, model } = this;
    const gives = [...new Set(model.bank.options.map((o) => o.give))];
    if (gives.length === 0) {
      modal.body.append(h('p', { text: t('trade.bankNone') }));
      return;
    }
    if (this.bankGive === null || !gives.includes(this.bankGive))
      this.bankGive = gives[0] as Resource;
    const gets = model.bank.options.filter((o) => o.give === this.bankGive).map((o) => o.receive);
    if (this.bankGet === null || !gets.includes(this.bankGet)) this.bankGet = gets[0] as Resource;
    modal.body.append(h('p', { text: t('trade.bankHelp') }), h('h3', { text: t('trade.give') }));
    const giveRow = h('div', {
      cls: 'res-row',
      attrs: { role: 'group', 'aria-label': t('trade.give') },
    });
    for (const r of gives) {
      const n = model.bank.ratio[r];
      const label = `${resName(r)} · ${t('trade.ratio', { n })} (${t(`trade.ratio${n}` as 'trade.ratio4')})`;
      giveRow.append(
        h(
          'button',
          {
            cls: `btn resbtn${this.bankGive === r ? ' on' : ''}`,
            aria: label,
            attrs: {
              type: 'button',
              'data-res': r,
              'aria-pressed': String(this.bankGive === r),
              'data-focus-key': `g-${r}`,
              'data-act': `bank-give-${r}`,
            },
            on: {
              click: () => {
                this.bankGive = r;
                this.render();
              },
            },
          },
          resChip(r),
          label,
        ),
      );
    }
    modal.body.append(giveRow, h('h3', { text: t('trade.get') }));
    const getRow = h('div', {
      cls: 'res-row',
      attrs: { role: 'group', 'aria-label': t('trade.get') },
    });
    for (const r of gets) {
      getRow.append(
        h(
          'button',
          {
            cls: `btn resbtn${this.bankGet === r ? ' on' : ''}`,
            aria: resName(r),
            attrs: {
              type: 'button',
              'data-res': r,
              'aria-pressed': String(this.bankGet === r),
              'data-focus-key': `r-${r}`,
              'data-act': `bank-get-${r}`,
            },
            on: {
              click: () => {
                this.bankGet = r;
                this.render();
              },
            },
          },
          resChip(r),
          resName(r),
        ),
      );
    }
    modal.body.append(getRow);
    const give = this.bankGive;
    const get = this.bankGet;
    modal.footer.append(
      button(t('trade.bankDo'), () => this.cb.bank(give, get), 'btn primary', {
        attrs: { 'data-act': 'bank-do' },
      }),
    );
  }

  private renderPlayers(): void {
    const { modal, model } = this;
    modal.body.append(h('p', { text: t('trade.playersHelp') }), h('h3', { text: t('trade.give') }));
    for (const r of RESOURCES) {
      modal.body.append(
        h(
          'div',
          { cls: 'give' },
          stepper(r, this.give[r], model.hand[r], (n) => {
            this.give = { ...this.give, [r]: n };
            if (n > 0) this.want = { ...this.want, [r]: 0 };
            this.render();
          }),
        ),
      );
    }
    const com = model.commodities;
    if (com !== undefined) {
      for (const c of COMS)
        modal.body.append(
          h(
            'div',
            { cls: 'give' },
            stepper(c, this.giveCom[c], com[c], (n) => {
              this.giveCom = { ...this.giveCom, [c]: n };
              if (n > 0) this.wantCom = { ...this.wantCom, [c]: 0 };
              this.render();
            }),
          ),
        );
    }
    modal.body.append(h('h3', { text: t('trade.get') }));
    if (com !== undefined) {
      for (const c of COMS)
        modal.body.append(
          h(
            'div',
            { cls: 'want' },
            stepper(c, this.wantCom[c], 9, (n) => {
              this.wantCom = { ...this.wantCom, [c]: n };
              if (n > 0) this.giveCom = { ...this.giveCom, [c]: 0 };
              this.render();
            }),
          ),
        );
    }
    for (const r of RESOURCES) {
      modal.body.append(
        h(
          'div',
          { cls: 'want' },
          stepper(r, this.want[r], 9, (n) => {
            this.want = { ...this.want, [r]: n };
            if (n > 0) this.give = { ...this.give, [r]: 0 };
            this.render();
          }),
        ),
      );
    }
    modal.footer.append(
      button(
        t('trade.propose'),
        () => {
          this.error = this.cb.propose(this.give, this.want, this.giveCom, this.wantCom) ?? '';
          if (this.error) this.render();
        },
        'btn primary',
        { attrs: { 'data-act': 'propose' } },
      ),
    );
  }

  private renderOffer(o: NonNullable<TradeModel['offer']>): void {
    const { modal } = this;
    const counter = o.countered ? o.answers.find((a) => a.answer === 'accept') : undefined;
    modal.body.append(
      h('p', {
        cls: 'offer',
        text: counter
          ? t('trade.counterTitle', {
              name: playerName(counter.id),
              give: fmtHand(o.give, o.giveCom),
              want: fmtHand(o.want, o.wantCom),
            })
          : t('trade.statusTitle', {
              give: fmtHand(o.give, o.giveCom),
              want: fmtHand(o.want, o.wantCom),
            }),
      }),
      h('h3', { text: t('trade.responses') }),
    );
    const list = h('ul', { cls: 'answers', attrs: { role: 'list' } });
    for (const a of o.answers) {
      const label =
        a.answer === 'accept'
          ? t('trade.accepted')
          : a.answer === 'reject'
            ? t('trade.rejected')
            : t('trade.pending');
      list.append(
        h('li', { cls: `ans ${a.answer ?? 'wait'}`, text: `${playerName(a.id)}: ${label}` }),
      );
    }
    modal.body.append(list);
    for (const p of o.confirmable) {
      modal.footer.append(
        button(
          t('trade.confirmWith', { name: playerName(p) }),
          () => this.cb.confirm(p),
          'btn primary',
          { attrs: { 'data-act': `confirm-trade-${p}` } },
        ),
      );
    }
    modal.footer.append(
      button(t('trade.cancel'), () => this.cb.cancel(), 'btn', {
        attrs: { 'data-act': 'cancel-trade' },
      }),
    );
  }
}

export interface IncomingModel {
  readonly from: PlayerId;
  readonly give: Hand;
  readonly want: Hand;
  readonly giveCom?: CommodityHand | undefined;
  readonly wantCom?: CommodityHand | undefined;
  readonly canAccept: boolean;
  readonly counters: readonly { give: Hand; want: Hand }[];
  /** What the viewer holds; present when they may still counter this offer. */
  readonly own?: { readonly hand: Hand; readonly commodities?: CommodityHand | undefined };
}

/** A bot's offer to the human: accept, reject, or pick one of the legal counter-offers. */
export function incomingTradeDialog(
  m: IncomingModel,
  cb: {
    accept(): void;
    reject(): void;
    counter(i: number): void;
    /** Returns a message when the engine refuses the terms. */
    custom(give: Hand, want: Hand, giveCom: CommodityHand, wantCom: CommodityHand): string | null;
  },
): Modal {
  const modal = new Modal(t('trade.incomingTitle', { name: playerName(m.from) }));
  modal.body.append(
    h('p', {
      cls: 'offer',
      text: t('trade.incoming', {
        give: fmtHand(m.give, m.giveCom),
        want: fmtHand(m.want, m.wantCom),
      }),
    }),
  );
  const ok = button(t('trade.accept'), () => cb.accept(), 'btn primary', {
    attrs: { 'data-act': 'accept' },
  });
  ok.disabled = !m.canAccept;
  if (!m.canAccept) ok.title = t('trade.cannotPay');
  modal.footer.append(
    ok,
    button(t('trade.reject'), () => cb.reject(), 'btn', { attrs: { 'data-act': 'reject' } }),
  );
  m.counters.forEach((c, i) => {
    modal.body.append(
      button(
        t('trade.counter', { give: fmtHand(c.give), want: fmtHand(c.want) }),
        () => cb.counter(i),
        'btn wide',
        { attrs: { 'data-act': `counter-${i}` } },
      ),
    );
  });
  if (m.own !== undefined) modal.body.append(counterBuilder(m.own, cb.custom));
  return modal;
}

/** Any terms the player likes. `give` and `want` in the result are from the proposer's side. */
function counterBuilder(
  own: NonNullable<IncomingModel['own']>,
  send: (give: Hand, want: Hand, giveCom: CommodityHand, wantCom: CommodityHand) => string | null,
): HTMLElement {
  const mine = { res: zeroHand(), com: zeroCom() };
  const theirs = { res: zeroHand(), com: zeroCom() };
  const box = h('details', { cls: 'counter-own' });
  const rows = h('div');
  const error = h('p', { cls: 'error', attrs: { role: 'alert' } });
  const side = (mineSide: boolean) => {
    const to = mineSide ? mine : theirs;
    const other = mineSide ? theirs : mine;
    const res = RESOURCES.map((r) =>
      stepper(r, to.res[r], mineSide ? own.hand[r] : 9, (n) => {
        to.res = { ...to.res, [r]: n };
        if (n > 0) other.res = { ...other.res, [r]: 0 };
        render();
      }),
    );
    const held = own.commodities;
    const com =
      held === undefined
        ? []
        : COMS.map((c) =>
            stepper(c, to.com[c], mineSide ? held[c] : 9, (n) => {
              to.com = { ...to.com, [c]: n };
              if (n > 0) other.com = { ...other.com, [c]: 0 };
              render();
            }),
          );
    return h('div', { cls: mineSide ? 'want' : 'give' }, ...res, ...com);
  };
  const render = () => {
    const focus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement.dataset['focusKey']
        : undefined;
    clear(rows);
    const mineEl = side(true);
    const theirsEl = side(false);
    rows.append(
      h('h3', { text: t('trade.give') }),
      mineEl,
      h('h3', { text: t('trade.get') }),
      theirsEl,
    );
    if (focus) rows.querySelector<HTMLElement>(`[data-focus-key="${focus}"]`)?.focus();
  };
  render();
  box.append(
    h('summary', { text: t('trade.ownCounter'), attrs: { 'data-act': 'own-counter' } }),
    rows,
    error,
    button(
      t('trade.sendCounter'),
      () => {
        // the proposer gives what I ask for, and wants what I offer
        error.textContent = send(theirs.res, mine.res, theirs.com, mine.com) ?? '';
      },
      'btn primary',
      { attrs: { 'data-act': 'send-counter' } },
    ),
  );
  return box;
}

// ---------- victory ----------
export interface VictoryModel {
  readonly winner: PlayerId;
  readonly youWon: boolean;
  readonly turns: number;
  readonly rows: readonly {
    readonly id: PlayerId;
    readonly vp: number;
    readonly settlements: number;
    readonly cities: number;
    readonly roads: number;
    /** Seafaring only: ships on the board and points from new islands. */
    readonly ships?: number;
    readonly islands?: number;
    readonly longest: number;
    readonly knights: number;
    readonly produced: number;
  }[];
  /** Index 0 = roll of 2 … index 10 = roll of 12. */
  readonly rolls: readonly number[];
}

export function victoryDialog(m: VictoryModel, cb: { again(): void; menu(): void }): Modal {
  const modal = new Modal(t('victory.title', { name: playerName(m.winner) }), {
    cls: 'wide victory',
  });
  modal.body.append(
    h('p', { cls: 'lead', text: t(m.youWon ? 'victory.you' : 'victory.other') }),
    h('h3', { text: t('victory.stats') }),
    h('p', { text: t('victory.turns', { n: m.turns }) }),
  );
  const sea = m.rows.some((r) => r.ships !== undefined);
  const head = [
    t('victory.player'),
    t('victory.points'),
    t('victory.settlements'),
    t('victory.cities'),
    t('victory.roads'),
    ...(sea ? [t('victory.ships'), t('victory.islands')] : []),
    t(sea ? 'victory.longestRoute' : 'victory.longest'),
    t('victory.knights'),
    t('victory.produced'),
  ];
  const table = h(
    'table',
    { cls: 'stats', aria: t('victory.table') },
    h('thead', {}, h('tr', {}, ...head.map((x) => h('th', { text: x, attrs: { scope: 'col' } })))),
    h(
      'tbody',
      {},
      ...m.rows.map((r) =>
        h(
          'tr',
          { cls: r.id === m.winner ? 'win' : '' },
          h('th', { text: playerName(r.id), attrs: { scope: 'row' } }),
          ...[
            r.vp,
            r.settlements,
            r.cities,
            r.roads,
            ...(sea ? [r.ships ?? 0, r.islands ?? 0] : []),
            r.longest,
            r.knights,
            r.produced,
          ].map((v) => h('td', { text: String(v) })),
        ),
      ),
    ),
  );
  const max = Math.max(1, ...m.rolls);
  const chart = h(
    'div',
    {
      cls: 'rolls',
      attrs: {
        role: 'img',
        'aria-label': `${t('victory.rolls')}: ${m.rolls.map((n, i) => `${i + 2}: ${n}`).join(t('log.sep'))}`,
      },
    },
    ...m.rolls.map((n, i) =>
      h(
        'div',
        { cls: 'bar', style: { '--h': `${(n / max) * 100}%` }, attrs: { 'aria-hidden': 'true' } },
        h('span', { text: String(n) }),
        h('i', { text: String(i + 2) }),
      ),
    ),
  );
  modal.body.append(table, h('h3', { text: t('victory.rolls') }), chart);
  const seat = DEFAULT_THEME.players[m.winner];
  if (seat) confetti(modal.el, [seat.color, seat.light], m.youWon ? 150 : 70);
  modal.footer.append(
    button(t('victory.again'), cb.again, 'btn primary', { attrs: { 'data-act': 'victory-again' } }),
    button(t('victory.menu'), cb.menu, 'btn', { attrs: { 'data-act': 'victory-menu' } }),
  );
  return modal;
}

// ---------- tutorial & settings ----------
export interface TutorialModel {
  readonly target: number;
  /** Seafaring pages: `only` shows them alone, after an expansion guide already seen. */
  readonly sea?: 'with' | 'only';
}

export function tutorialDialog(m: TutorialModel, onDone: () => void): Modal {
  const basics = [
    t(m.sea ? 'tut.1sea' : 'tut.1', { n: m.target }),
    ...([2, 3, 4, 5, 6] as const).map((k) => t(`tut.${k}`)),
  ];
  const sea = ([1, 2, 3, 4, 5] as const).map((k) => t(`tut.sea${k}`));
  const pages = m.sea === 'only' ? sea : m.sea ? [...basics, ...sea] : basics;
  let i = 1;
  const N = pages.length;
  const modal = new Modal(t(m.sea === 'only' ? 'tut.seaTitle' : 'tut.title'), { cls: 'tutorial' });
  const render = () => {
    clear(modal.body);
    clear(modal.footer);
    modal.body.append(
      h('p', { cls: 'lead', text: pages[i - 1] ?? '' }),
      h('p', { cls: 'step', text: t('tut.step', { i, n: N }) }),
    );
    modal.footer.append(
      i < N
        ? button(
            t('tut.next'),
            () => {
              i += 1;
              render();
              modal.focusFirst();
            },
            'btn primary',
            { attrs: { 'data-act': 'tut-next' } },
          )
        : button(
            t('tut.done'),
            () => {
              modal.close();
              onDone();
            },
            'btn primary',
            { attrs: { 'data-act': 'tut-done' } },
          ),
      button(
        t('tut.skip'),
        () => {
          modal.close();
          onDone();
        },
        'btn',
        { attrs: { 'data-act': 'tut-skip' } },
      ),
    );
  };
  render();
  return modal;
}

export function settingsDialog(
  s: Settings,
  cb: { change(next: Settings): void; menu(): void; help(): void },
): Modal {
  const modal = new Modal(t('settings.title'), { closable: true });
  const render = (cur: Settings) => {
    clear(modal.body);
    const speed = h('div', {
      cls: 'res-row',
      attrs: { role: 'radiogroup', 'aria-label': t('settings.speed') },
    });
    for (const v of ['fast', 'normal'] as const) {
      const label = t(`speed.${v}`);
      speed.append(
        h('button', {
          cls: `btn${cur.speed === v ? ' on' : ''}`,
          text: label,
          aria: label,
          attrs: {
            type: 'button',
            role: 'radio',
            'aria-checked': String(cur.speed === v),
            'data-speed': v,
          },
          on: {
            click: () => {
              const n = { ...cur, speed: v };
              cb.change(n);
              render(n);
            },
          },
        }),
      );
    }
    const skip = h('input', {
      attrs: { type: 'checkbox', id: 'opt-skip', ...(cur.skip ? { checked: '' } : {}) },
      on: {
        change: (e) => {
          const n = { ...cur, skip: (e.target as HTMLInputElement).checked };
          cb.change(n);
          render(n);
        },
      },
    });
    modal.body.append(
      h('h3', { text: t('settings.speed') }),
      speed,
      h(
        'label',
        { cls: 'check', attrs: { for: 'opt-skip' } },
        skip,
        h('span', { text: t('settings.skip') }),
      ),
    );
    clear(modal.footer);
    modal.footer.append(
      button(t('settings.help'), () => {
        modal.close();
        cb.help();
      }),
      button(
        t('settings.menu'),
        () => {
          modal.close();
          cb.menu();
        },
        'btn',
        { attrs: { 'data-act': 'settings-menu' } },
      ),
    );
  };
  render(s);
  return modal;
}
