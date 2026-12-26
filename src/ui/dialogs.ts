import {
  COMMODITIES,
  RESOURCES,
  type Card,
  type CommodityHand,
  type Hand,
  type PlayerId,
  type Resource,
} from '../engine';
import { sound } from '../render/sound';
import { DEFAULT_THEME } from '../render/theme';
import { confetti } from './confetti';
import { button, clear, h } from './dom';
import { cardName, playerName, t, tParts } from './i18n';
import type { Settings } from './model';
import { Modal } from './modal';
import {
  explain,
  goods,
  options,
  price,
  seal,
  seatVars,
  slider,
  stepper,
  toggle,
  type Price,
  type Stepper,
} from './parts';

const zeroHand = (): Hand => ({ wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 });
const zeroCom = (): CommodityHand => ({ fabric: 0, ingot: 0, scroll: 0 });
const isRes = (c: Card): c is Resource => (RESOURCES as readonly Card[]).includes(c);

/** Resource and commodity cards chosen together. */
type Cards = Record<Card, number>;
const noCards = (): Cards => ({ ...zeroHand(), ...zeroCom() });
const split = (c: Cards): [Hand, CommodityHand] => [
  { wood: c.wood, brick: c.brick, wool: c.wool, grain: c.grain, ore: c.ore },
  { fabric: c.fabric, ingot: c.ingot, scroll: c.scroll },
];
const kindsOf = (withCommodities: boolean): readonly Card[] =>
  withCommodities ? [...RESOURCES, ...COMMODITIES] : RESOURCES;

/** `[−] n [+]` for one kind of card, with its picture and name in front. */
const goodsStepper = (
  id: Card,
  value: number,
  max: number,
  onChange: (n: number) => void,
): Stepper =>
  stepper({
    name: cardName(id),
    value,
    max,
    less: t('dlg.dec', { res: cardName(id) }),
    more: t('dlg.inc', { res: cardName(id) }),
    onChange,
    lead: [goods(id), h('span', { cls: 'sname', text: cardName(id) })],
    attrs: { 'data-res': id },
  });

/** A button for one kind of card, for choices of a single kind. */
function goodsButton(
  id: Card,
  o: {
    readonly act: string;
    readonly on: () => void;
    readonly label?: string;
    readonly note?: string;
    readonly pressed?: boolean;
  },
): HTMLButtonElement {
  return h(
    'button',
    {
      cls: 'btn goods-btn',
      aria: o.label ?? cardName(id),
      attrs: {
        type: 'button',
        'data-res': id,
        'data-act': o.act,
        ...(o.pressed === undefined ? {} : { 'aria-pressed': String(o.pressed) }),
      },
      on: { click: o.on },
    },
    goods(id),
    h('b', { text: cardName(id) }),
    o.note ? h('small', { text: o.note }) : null,
  );
}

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
  const pick = noCards();
  const held: Partial<Cards> = { ...m.hand, ...m.commodities };
  const count = h('p', { cls: 'count', attrs: { role: 'status' } });
  const ok = button(
    m.confirm ?? t('discard.confirm'),
    () => m.isLegal(...split(pick)) && m.onConfirm(...split(pick)),
    'btn primary',
    { attrs: { 'data-act': 'discard-confirm' } },
  );
  const show = () => {
    count.textContent = t('discard.count', {
      a: Object.values(pick).reduce((a, b) => a + b, 0),
      b: m.owed,
    });
    explain(ok, m.isLegal(...split(pick)) ? null : count.textContent);
  };
  const rows = kindsOf(true)
    .filter((id) => (held[id] ?? 0) > 0)
    .map((id) => {
      const row = goodsStepper(id, 0, held[id] ?? 0, (n) => {
        pick[id] = n;
        row.set(n);
        show();
      });
      return row.el;
    });
  modal.body.append(
    h('p', { text: m.help ?? t('discard.help') }),
    h('div', { cls: 'goods-rows' }, ...rows),
    count,
  );
  modal.footer.append(ok);
  show();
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
    const b = button(
      t('steal.victim', { name: playerName(v.id), n: v.cards }),
      () => onPick(v.id),
      'btn wide',
      { attrs: { 'data-act': `steal-${v.id}` } },
    );
    b.prepend(seal(v.id));
    modal.body.append(b);
  }
  return modal;
}

// ---------- monopoly / year of plenty ----------
export function monopolyDialog(onPick: (r: Resource) => void, onClose: () => void): Modal {
  const modal = new Modal(t('monopoly.title'), { closable: true, onClose });
  modal.body.append(
    h('p', { text: t('monopoly.help') }),
    h(
      'div',
      { cls: 'goods-row' },
      ...RESOURCES.map((r) => goodsButton(r, { act: `monopoly-${r}`, on: () => onPick(r) })),
    ),
  );
  return modal;
}

export function plentyDialog(
  isLegal: (pair: [Resource, Resource]) => boolean,
  onConfirm: (pair: [Resource, Resource]) => void,
  onClose: () => void,
): Modal {
  const modal = new Modal(t('plenty.title'), { closable: true, onClose });
  const picks: Resource[] = [];
  const pair = () => (picks.length === 2 ? ([picks[0], picks[1]] as [Resource, Resource]) : null);
  const help = h('p');
  const chosen = h('p', { cls: 'picks', attrs: { role: 'status' } });
  const ok = button(
    t('plenty.confirm'),
    () => {
      const p = pair();
      if (p && isLegal(p)) onConfirm(p);
    },
    'btn primary',
    { attrs: { 'data-act': 'plenty-confirm' } },
  );
  const show = () => {
    help.textContent = t('plenty.help', { a: picks.length });
    const need: Record<string, number> = {};
    for (const r of picks) need[r] = (need[r] ?? 0) + 1;
    chosen.replaceChildren(...(picks.length > 0 ? [price(need as Price)] : []));
    const p = pair();
    explain(ok, p === null ? help.textContent : isLegal(p) ? null : t('err.BANK_EMPTY'));
  };
  modal.body.append(
    help,
    h(
      'div',
      { cls: 'goods-row' },
      ...RESOURCES.map((r) =>
        goodsButton(r, {
          act: `plenty-${r}`,
          on: () => {
            if (picks.length < 2) picks.push(r);
            show();
          },
        }),
      ),
    ),
    chosen,
  );
  modal.footer.append(
    ok,
    button(t('dlg.cancel'), () => {
      picks.length = 0;
      show();
    }),
  );
  show();
  return modal;
}

// ---------- trade ----------
/** Swaps with the bank that the engine lists as legal, with the price of each kind to give. */
export interface SwapModel {
  readonly options: readonly { readonly give: Card; readonly receive: Card }[];
  readonly ratio: Readonly<Partial<Record<Card, number>>>;
}

export interface TradeModel {
  readonly hand: Hand;
  /** The viewer's commodity cards; absent in a base game. */
  readonly commodities?: CommodityHand;
  readonly bank: SwapModel;
  /** Swaps that give a commodity; absent in a base game. */
  readonly exchange?: SwapModel;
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
  exchange(give: Card, receive: Card): void;
  /** Returns an Arabic error message when the engine refused the offer. */
  propose(give: Hand, want: Hand, giveCom: CommodityHand, wantCom: CommodityHand): string | null;
  confirm(partner: PlayerId): void;
  cancel(): void;
}

type TradeTab = 'bank' | 'exchange' | 'players';

export class TradeDialog {
  readonly modal: Modal;
  private model: TradeModel;
  private tab: TradeTab = 'bank';
  private swapGive: Card | null = null;
  private swapGet: Card | null = null;
  private readonly give = noCards();
  private readonly want = noCards();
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
    // the pressed button is drawn again, so the focus goes to its successor
    const at = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const act = at && modal.el.contains(at) ? at.dataset['act'] : undefined;
    clear(modal.body);
    clear(modal.footer);
    if (model.offer) this.renderOffer(model.offer);
    else {
      modal.body.append(this.tabs());
      if (this.tab === 'players') this.renderPlayers();
      else this.renderSwap();
      if (this.error)
        modal.body.append(h('p', { cls: 'error', text: this.error, attrs: { role: 'alert' } }));
    }
    if (act) modal.el.querySelector<HTMLElement>(`[data-act="${act}"]`)?.focus();
  }

  private tabs(): HTMLElement {
    const ids: readonly [TradeTab, string][] = [
      ['bank', t('trade.tabBank')],
      ...(this.model.exchange ? [['exchange', t('x.exchange')] as [TradeTab, string]] : []),
      ['players', t('trade.tabPlayers')],
    ];
    return tabRow(ids, this.tab, (id) => {
      this.tab = id;
      this.error = '';
      this.render();
    });
  }

  private renderSwap(): void {
    const { modal, model } = this;
    const own = this.tab === 'exchange' ? model.exchange : model.bank;
    const list = own?.options ?? [];
    const gives = kindsOf(true).filter((id) => list.some((o) => o.give === id));
    if (gives.length === 0) {
      modal.body.append(h('p', { cls: 'empty', text: t('trade.bankNone') }));
      return;
    }
    if (this.swapGive === null || !gives.includes(this.swapGive)) this.swapGive = gives[0] as Card;
    const give = this.swapGive;
    const gets = kindsOf(true).filter((id) =>
      list.some((o) => o.give === give && o.receive === id),
    );
    if (this.swapGet === null || !gets.includes(this.swapGet)) this.swapGet = gets[0] as Card;
    const get = this.swapGet;
    const row = (label: string, ids: readonly Card[], make: (id: Card) => HTMLElement) =>
      h(
        'div',
        {},
        h('h3', { text: label }),
        h(
          'div',
          { cls: 'goods-row', attrs: { role: 'group', 'aria-label': label } },
          ...ids.map(make),
        ),
      );
    modal.body.append(
      h('p', { text: t('trade.bankHelp') }),
      row(t('trade.give'), gives, (id) => {
        const n = own?.ratio[id] ?? 4;
        const rate = t('trade.ratio', { n });
        return goodsButton(id, {
          act: `bank-give-${id}`,
          pressed: id === give,
          note: rate,
          label: `${cardName(id)} · ${rate}${isRes(id) ? ` (${t(`trade.ratio${n}` as 'trade.ratio4')})` : ''}`,
          on: () => {
            this.swapGive = id;
            this.render();
          },
        });
      }),
      row(t('trade.get'), gets, (id) =>
        goodsButton(id, {
          act: `bank-get-${id}`,
          pressed: id === get,
          on: () => {
            this.swapGet = id;
            this.render();
          },
        }),
      ),
    );
    modal.footer.append(
      button(
        t('trade.bankDo'),
        () => {
          if (this.tab === 'exchange') this.cb.exchange(give, get);
          else if (isRes(give) && isRes(get)) this.cb.bank(give, get);
        },
        'btn primary',
        { attrs: { 'data-act': 'bank-do' } },
      ),
    );
  }

  private renderPlayers(): void {
    const { modal, model } = this;
    modal.body.append(
      h('p', { text: t('trade.playersHelp') }),
      dealBuilder(
        ['give', this.give, { ...model.hand, ...model.commodities }],
        ['want', this.want, null],
        model.commodities !== undefined,
      ),
    );
    modal.footer.append(
      button(
        t('trade.propose'),
        () => {
          const [give, giveCom] = split(this.give);
          const [want, wantCom] = split(this.want);
          this.error = this.cb.propose(give, want, giveCom, wantCom) ?? '';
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
    const terms = { give: cardsOf(o.give, o.giveCom), want: cardsOf(o.want, o.wantCom) };
    modal.body.append(
      h(
        'p',
        { cls: 'offer' },
        ...(counter
          ? tParts<Node | string>('trade.counterTitle', {
              name: playerName(counter.id),
              ...terms,
            })
          : tParts<Node | string>('trade.statusTitle', terms)),
      ),
      h('h3', { text: t('trade.responses') }),
      h(
        'ul',
        { cls: 'answers', attrs: { role: 'list' } },
        ...o.answers.map((a) =>
          h(
            'li',
            { cls: `ans ${a.answer ?? 'wait'}` },
            seal(a.id),
            h('span', {
              text: `${playerName(a.id)}: ${t(
                a.answer === 'accept'
                  ? 'trade.accepted'
                  : a.answer === 'reject'
                    ? 'trade.rejected'
                    : 'trade.pending',
              )}`,
            }),
          ),
        ),
      ),
    );
    for (const p of o.confirmable) {
      modal.footer.append(
        button(
          t('trade.confirmWith', { name: playerName(p) }),
          () => this.cb.confirm(p),
          // brass says there is one next step; two willing players are a choice
          o.confirmable.length > 1 ? 'btn' : 'btn primary',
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

/** The cards of one side of an offer, as pictures inside the sentence. */
const cardsOf = (hand: Hand, com?: CommodityHand): HTMLElement => price({ ...hand, ...com });

/** Tabs of one dialog or sheet. */
export function tabRow<T extends string>(
  ids: readonly (readonly [T, string])[],
  current: T,
  pick: (id: T) => void,
): HTMLElement {
  return h(
    'div',
    { cls: 'tabs', attrs: { role: 'tablist' } },
    ...ids.map(([id, label]) =>
      h('button', {
        cls: `tab ${id}`,
        text: label,
        aria: label,
        attrs: {
          type: 'button',
          role: 'tab',
          'aria-selected': String(id === current),
          'data-tab': id,
          'data-act': `tab-${id}`,
        },
        on: { click: () => pick(id) },
      }),
    ),
  );
}

/**
 * Two columns of steppers, what I give and what I want. A kind of card is only ever on one side, so
 * choosing it on one side takes it off the other. `cards` are changed in place.
 */
function dealBuilder(
  mine: readonly [cls: string, cards: Cards, held: Partial<Cards>],
  theirs: readonly [cls: string, cards: Cards, held: null],
  withCommodities: boolean,
  changed: () => void = () => undefined,
): HTMLElement {
  const rows: [Partial<Record<Card, Stepper>>, Partial<Record<Card, Stepper>>] = [{}, {}];
  const side = (i: 0 | 1, label: string) => {
    const [cls, cards, held] = i === 0 ? mine : theirs;
    const other = (i === 0 ? theirs : mine)[1];
    return h(
      'div',
      { cls: `deal-side ${cls}`, attrs: { role: 'group', 'aria-label': label } },
      h('h3', { text: label }),
      ...kindsOf(withCommodities).map((id) => {
        const row = goodsStepper(id, cards[id], held ? (held[id] ?? 0) : 9, (n) => {
          cards[id] = n;
          row.set(n);
          if (n > 0) {
            other[id] = 0;
            rows[i === 0 ? 1 : 0][id]?.set(0);
          }
          changed();
        });
        rows[i][id] = row;
        return row.el;
      }),
    );
  };
  return h('div', { cls: 'deal' }, side(0, t('trade.give')), side(1, t('trade.get')));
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
  const modal = new Modal(t('trade.incomingTitle', { name: playerName(m.from) }), { cls: 'wide' });
  modal.body.append(
    h(
      'p',
      { cls: 'offer' },
      ...tParts('trade.incoming', {
        give: cardsOf(m.give, m.giveCom),
        want: cardsOf(m.want, m.wantCom),
      }),
    ),
  );
  const ok = button(t('trade.accept'), () => m.canAccept && cb.accept(), 'btn primary', {
    attrs: { 'data-act': 'accept' },
  });
  explain(ok, m.canAccept ? null : t('trade.cannotPay'));
  if (!m.canAccept) modal.body.append(h('p', { cls: 'hint', text: t('trade.cannotPay') }));
  modal.footer.append(
    ok,
    button(t('trade.reject'), () => cb.reject(), 'btn', { attrs: { 'data-act': 'reject' } }),
  );
  m.counters.forEach((c, i) => {
    modal.body.append(
      h(
        'button',
        {
          cls: 'btn wide counter',
          attrs: { type: 'button', 'data-act': `counter-${i}` },
          on: { click: () => cb.counter(i) },
        },
        h('span', {}, ...tParts('trade.counter', { give: cardsOf(c.give), want: cardsOf(c.want) })),
      ),
    );
  });
  if (m.own !== undefined) modal.body.append(counterBuilder(m.own, cb.custom, modal.footer, ok));
  return modal;
}

/**
 * Any terms the player likes; the button that sends them joins the others in `footer` while the
 * builder is open. `give` and `want` in the result are from the proposer's side.
 */
function counterBuilder(
  own: NonNullable<IncomingModel['own']>,
  send: (give: Hand, want: Hand, giveCom: CommodityHand, wantCom: CommodityHand) => string | null,
  footer: HTMLElement,
  accept: HTMLElement,
): HTMLElement {
  const mine = noCards();
  const theirs = noCards();
  const error = h('p', { cls: 'error', attrs: { role: 'alert' } });
  const go = button(
    t('trade.sendCounter'),
    () => {
      if (go.getAttribute('aria-disabled') === 'true') return;
      const [give, giveCom] = split(theirs);
      const [want, wantCom] = split(mine);
      error.textContent = send(give, want, giveCom, wantCom) ?? '';
    },
    'btn primary',
    { attrs: { 'data-act': 'send-counter' } },
  );
  const some = (c: Cards) => Object.values(c).some((n) => n > 0);
  // an offer has something on both sides
  const check = () => explain(go, some(mine) && some(theirs) ? null : t('trade.bothSides'));
  check();
  const el = h(
    'details',
    {
      cls: 'counter-own',
      on: {
        toggle: () => {
          if (el.open) footer.append(go);
          else go.remove();
          // brass goes to the button of what the player is doing
          accept.classList.toggle('primary', !el.open);
        },
      },
    },
    h('summary', { text: t('trade.ownCounter'), attrs: { 'data-act': 'own-counter' } }),
    // the proposer gives what I ask for, and wants what I offer
    dealBuilder(
      ['want', mine, { ...own.hand, ...own.commodities }],
      ['give', theirs, null],
      own.commodities !== undefined,
      check,
    ),
    error,
  );
  return el;
}

// ---------- results ----------
export interface Standing {
  readonly seat: number;
  readonly name: string;
  readonly points: number;
  /** Equal points share a place in table mode; the bot game has one winner. */
  readonly place: number;
  /** Facts beside the name, such as city levels. */
  readonly extra?: Node | null;
}

/** The players from the first place down, in both modes. */
export const standings = (rows: readonly Standing[]): HTMLElement =>
  h(
    'ol',
    { cls: 'standings', attrs: { role: 'list' } },
    ...[...rows]
      .sort((a, b) => a.place - b.place)
      .map((r) =>
        h(
          'li',
          { cls: r.place === 1 ? 'first' : '', style: seatVars(r.seat) },
          h('b', { cls: 'place-n', text: String(r.place) }),
          seal(r.seat),
          h('span', { cls: 'who' }, h('b', { text: r.name }), r.extra ?? null),
          h('b', {
            cls: 'points',
            text: String(r.points),
            aria: t('hud.points', { n: r.points }),
            attrs: { role: 'img' },
          }),
        ),
      ),
  );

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

type Fact = readonly [label: string, of: (r: VictoryModel['rows'][number]) => number];
const seaFacts: readonly Fact[] = [
  [t('victory.ships'), (r) => r.ships ?? 0],
  [t('victory.islands'), (r) => r.islands ?? 0],
];

export function victoryDialog(m: VictoryModel, cb: { again(): void; menu(): void }): Modal {
  const modal = new Modal(t('victory.title', { name: playerName(m.winner) }), {
    cls: 'wide victory',
  });
  const ranked = [...m.rows].sort(
    (a, b) => Number(b.id === m.winner) - Number(a.id === m.winner) || b.vp - a.vp,
  );
  modal.body.append(
    h('p', { cls: 'lead', text: t(m.youWon ? 'victory.you' : 'victory.other') }),
    standings(
      ranked.map((r) => ({
        seat: r.id,
        name: playerName(r.id),
        points: r.vp,
        place: 1 + ranked.filter((o) => o.id !== r.id && (o.id === m.winner || o.vp > r.vp)).length,
      })),
    ),
    h('h3', { text: t('victory.stats') }),
    h('p', { cls: 'hint', text: t('victory.turns', { n: m.turns }) }),
  );
  const sea = m.rows.some((r) => r.ships !== undefined);
  const facts: readonly Fact[] = [
    [t('victory.settlements'), (r) => r.settlements],
    [t('victory.cities'), (r) => r.cities],
    [t('victory.roads'), (r) => r.roads],
    ...(sea ? seaFacts : []),
    [t(sea ? 'victory.longestRoute' : 'victory.longest'), (r) => r.longest],
    [t('victory.knights'), (r) => r.knights],
    [t('victory.produced'), (r) => r.produced],
  ];
  // a column for each player, so the table fits a phone
  const table = h(
    'table',
    { cls: 'stats', aria: t('victory.table') },
    h(
      'thead',
      {},
      h(
        'tr',
        {},
        h('td'),
        ...ranked.map((r) =>
          h(
            'th',
            { cls: r.id === m.winner ? 'win' : '', attrs: { scope: 'col' } },
            seal(r.id),
            h('span', { text: playerName(r.id) }),
          ),
        ),
      ),
    ),
    h(
      'tbody',
      {},
      ...facts.map(([label, of]) => {
        const best = Math.max(...ranked.map(of));
        // a mark for whoever stands alone at the top, not for a tie
        const alone = best > 0 && ranked.filter((r) => of(r) === best).length === 1;
        return h(
          'tr',
          {},
          h('th', { text: label, attrs: { scope: 'row' } }),
          ...ranked.map((r) =>
            h('td', { cls: alone && of(r) === best ? 'best' : '', text: String(of(r)) }),
          ),
        );
      }),
    ),
  );
  modal.body.append(table, h('h3', { text: t('victory.rolls') }), rollChart(m.rolls));
  const seat = DEFAULT_THEME.players[m.winner];
  if (seat) confetti(modal.el, [seat.color, seat.light], m.youWon ? 150 : 70);
  modal.footer.append(
    button(t('victory.again'), cb.again, 'btn primary', { attrs: { 'data-act': 'victory-again' } }),
    button(t('victory.menu'), cb.menu, 'btn', { attrs: { 'data-act': 'victory-menu' } }),
  );
  return modal;
}

/** How often each total from 2 to 12 came. */
export function rollChart(rolls: readonly number[]): HTMLElement {
  const max = Math.max(1, ...rolls);
  return h(
    'div',
    {
      cls: 'rolls',
      attrs: {
        role: 'img',
        'aria-label': `${t('victory.rolls')}: ${rolls.map((n, i) => `${i + 2}: ${n}`).join(t('log.sep'))}`,
      },
    },
    ...rolls.map((n, i) =>
      h(
        'div',
        { cls: 'bar', style: { '--h': `${(n / max) * 100}%` }, attrs: { 'aria-hidden': 'true' } },
        h('span', { text: String(n) }),
        h('i', { text: String(i + 2) }),
      ),
    ),
  );
}

// ---------- guides & settings ----------
/** One page of a guide at a time, with "next" and "skip". */
export function guideDialog(title: string, pages: readonly string[], onDone: () => void): Modal {
  let i = 0;
  const modal = new Modal(title, { cls: 'tutorial' });
  const end = () => {
    modal.close();
    onDone();
  };
  const render = () => {
    clear(modal.body);
    clear(modal.footer);
    modal.body.append(
      h('p', { cls: 'lead', text: pages[i] ?? '' }),
      h('p', { cls: 'step', text: t('tut.step', { i: i + 1, n: pages.length }) }),
    );
    modal.footer.append(
      i < pages.length - 1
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
        : button(t('tut.done'), end, 'btn primary', { attrs: { 'data-act': 'tut-done' } }),
      button(t('tut.skip'), end, 'btn', { attrs: { 'data-act': 'tut-skip' } }),
    );
  };
  render();
  return modal;
}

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
  return guideDialog(
    t(m.sea === 'only' ? 'tut.seaTitle' : 'tut.title'),
    m.sea === 'only' ? sea : m.sea ? [...basics, ...sea] : basics,
    onDone,
  );
}

/** Loudness and the sea only matter while there is sound at all. */
function soundSettings(s: Settings, change: (p: Partial<Settings>) => void): Node[] {
  const volume = slider({
    id: 'opt-volume',
    label: t('settings.volume'),
    value: s.volume,
    onChange: (v) => {
      change({ volume: v });
      // heard at once at its new loudness
      sound.play('total');
    },
  });
  const sea = toggle({
    id: 'opt-sea',
    label: t('settings.sea'),
    on: s.sea,
    onChange: (on) => change({ sea: on }),
  });
  const parts = [volume, sea];
  const follow = (on: boolean) => parts.forEach((p) => (p.input.disabled = !on));
  follow(s.sound);
  const main = toggle({
    id: 'opt-sound',
    label: t('settings.sound'),
    on: s.sound,
    onChange: (on) => {
      change({ sound: on });
      follow(on);
    },
  });
  return [h('div', { cls: 'switches' }, main.el, sea.el), volume.el];
}

/** The settings of both modes. Each screen says which buttons it needs. */
export function settingsDialog(
  s: Settings,
  cb: { change(next: Settings): void; menu?(): void; help?(): void },
  o: {
    /** False on the table, where no opponent is played by the device. */
    readonly speed?: boolean;
    /** Settings of one screen only, above the shared ones. */
    readonly more?: readonly Node[];
    readonly buttons?: readonly Node[];
  } = {},
): Modal {
  const modal = new Modal(t('settings.title'), { closable: true });
  let cur = s;
  const change = (p: Partial<Settings>) => {
    cur = { ...cur, ...p };
    cb.change(cur);
  };
  const leave = (to: () => void) => () => {
    modal.close();
    to();
  };
  modal.body.append(
    ...(o.more ?? []),
    ...(o.speed === false
      ? []
      : [
          options({
            name: 'speed',
            legend: t('settings.speed'),
            values: ['fast', 'normal'] as const,
            value: cur.speed,
            label: (v) => t(`speed.${v}`),
            kind: 'segment',
            onChange: (speed) => change({ speed }),
          }).el,
        ]),
    toggle({
      id: 'opt-skip',
      label: t('settings.skip'),
      on: cur.skip,
      onChange: (skip) => change({ skip }),
    }).el,
    ...soundSettings(cur, change),
  );
  modal.footer.append(
    ...(o.buttons ?? []),
    ...(cb.help
      ? [
          button(t('settings.help'), leave(cb.help), 'btn', {
            attrs: { 'data-act': 'settings-help' },
          }),
        ]
      : []),
    ...(cb.menu
      ? [
          button(t('settings.menu'), leave(cb.menu), 'btn', {
            attrs: { 'data-act': 'settings-menu' },
          }),
        ]
      : []),
  );
  return modal;
}

/** Asks before something that cannot be taken back. */
export function confirmDialog(o: {
  readonly title: string;
  readonly text: string;
  readonly yes: string;
  readonly act: string;
  readonly onYes: () => void;
  readonly cls?: string;
}): Modal {
  const modal = new Modal(o.title, { closable: true, ...(o.cls ? { cls: o.cls } : {}) });
  modal.body.append(h('p', { text: o.text }));
  modal.footer.append(
    button(
      o.yes,
      () => {
        modal.close();
        o.onYes();
      },
      'btn primary',
      { attrs: { 'data-act': o.act } },
    ),
    button(t('dlg.cancel'), () => modal.close(), 'btn', { attrs: { 'data-act': 'confirm-no' } }),
  );
  return modal;
}
