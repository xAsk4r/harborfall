// Table mode with every piece on the device (docs/design/TABLE-PLAN.md). Real positions of one
// six-player game on 30 hexes, played by the engine of the spike and frozen in live.json.
// ?dir=a&screen=live&view=setup|turn|gain|raid|prep|blue
import { BOONS, bankSupply, type BoonId, type Card, type Track } from '../../../src/engine';
import { boonName, boonText, cardName, cardPart, t, trackName } from '../../../src/ui/i18n';
import { boardSvg, type BoardData } from './board';
import {
  BOON_CARDS,
  COLORS,
  DECK_COLOR,
  PLAYING,
  WILDS_PER_BOX,
  packing,
  type CardColor,
  type Face,
} from '../../../src/ui/table/links';
import data from './live.json';
import {
  BUILDS,
  button,
  die,
  eventDie,
  goods,
  icon,
  iconButton,
  price,
  raidSteps,
  seal,
  type Build,
  type Icon,
} from './parts';
import { COLOR_AR, COLOR_F, FACE_AR, LIVE, STATUS_AR, TOUCHES_AR } from './words';

type View = 'setup' | 'turn' | 'gain' | 'raid' | 'prep' | 'blue';
const view = (new URLSearchParams(location.search).get('view') ?? 'turn') as View;
export const liveClass = `v-${view}`;
const book = view === 'prep' || view === 'blue';
const s = view === 'raid' ? data.raid : view === 'setup' ? data.setup : data.turn;
const NAMES = ['سعد', 'نورة', 'فهد', 'ريم', 'ليان', 'ناصر'];
const say = (text: string, v: Readonly<Record<string, string | number>>): string =>
  text.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));
const vars = (i: number): string =>
  `--c:var(--seat-${i});--d:var(--seat-${i}-d);--fill:var(--seat-${i}-f);--on:var(--seat-${i}-on)`;
const under = (n: number): string => (n === 6 || n === 9 ? 'same' : '');

interface Fact {
  readonly type: string;
  readonly player?: number;
  readonly resource?: string;
  readonly commodity?: string;
  readonly amount?: number;
  readonly face?: string;
  readonly strength?: number;
  readonly defense?: number;
}
const events: readonly Fact[] = s.events;
const dice = s.dice ?? [1, 1];
const total = (dice[0] ?? 0) + (dice[1] ?? 0);
const face = (events.find((e) => e.type === 'omen_rolled')?.face ?? 'sail') as Track | 'sail';

// ---------- the strip ----------
const badge = (i: Icon, n: number, label: string): string =>
  `<span class="badge-s" title="${label}">${icon(i)}<b>${n}</b></span>`;
const chip = (i: number): string => {
  const p = s.seats[i];
  if (!p) return '';
  const capital = s.buildings.find((b) => b.seat === i && b.capital !== null)?.capital;
  const badges =
    view === 'setup'
      ? ''
      : [
          p.longest ? badge('bridge', p.road, 'أطول طريق') : '',
          (p.strength ?? 0) > 0 ? badge('sword', p.strength ?? 0, 'قوة الفرسان النشطين') : '',
          capital
            ? `<span class="badge-s cap ${capital}" title="عاصمة">${icon('crown')}</span>`
            : '',
        ].join('');
  return `<button type="button" class="place${i === s.current ? ' current' : ''}" style="${vars(i)}" aria-label="${NAMES[i]}، ${t('hud.points', { n: p.vp })}">${seal(i)}<b class="who">${NAMES[i]}</b><b class="score ${under(p.vp)}">${p.vp}</b><span class="badges">${badges}</span></button>`;
};

// ---------- tiles ----------
const tile = (b: Build): string =>
  `<button type="button" class="btn build-tile" aria-pressed="${view === 'turn' && b.id === 'settlement'}"><span class="pic-box">${b.pic}</span><span class="label">${b.label}</span>${price(b.need)}</button>`;
const plain = (i: Icon, label: string): string =>
  `<button type="button" class="btn build-tile plain"><span class="pic-box">${icon(i)}</span><span class="label">${label}</span></button>`;
const tiles = (): string =>
  `<div class="tiles">${BUILDS.filter((b) => b.id !== 'trade')
    .map(tile)
    .join(
      '',
    )}${plain('crown', LIVE.develop)}${plain('boon', LIVE.played)}${plain('undo', LIVE.undo)}</div>`;

const side = (i: Icon, label: string, extra = ''): string =>
  `<button type="button" class="btn side-btn" aria-label="${label}" aria-expanded="${book && i === 'book'}">${icon(i)}<span>${label}</span>${extra}</button>`;

// ---------- the distribution window ----------
const who = (i: number, extra = ''): string =>
  `<span class="who-tag" style="${vars(i)}">${seal(i)}<b>${NAMES[i]}</b>${extra}</span>`;
const gains = (): string => {
  const got = NAMES.map(() => [] as string[]);
  for (const e of events)
    if (e.type === 'resources_produced' || e.type === 'commodities_produced')
      got[e.player ?? 0]?.push(
        `<span class="got-n"><b>${e.amount}</b>${goods(e.resource ?? e.commodity ?? '')}<small>${cardName((e.resource ?? e.commodity) as Card)}</small></span>`,
      );
  const pick = events.filter((e) => e.type === 'academy_resource').map((e) => e.player);
  const order = NAMES.map((_, k) => (s.current + k) % NAMES.length);
  const none = order.filter((i) => got[i]?.length === 0 && !pick.includes(i));
  return `<h3>${LIVE.take}</h3><ul class="gains">${order
    .filter((i) => (got[i]?.length ?? 0) > 0)
    .map((i) => `<li>${who(i)}${got[i]?.join('')}</li>`)
    .join(
      '',
    )}${pick.map((i) => `<li>${who(i ?? 0)}<span class="any">${LIVE.any}</span></li>`).join('')}</ul>${none.length ? `<p class="none">${LIVE.none}: ${none.map((i) => NAMES[i]).join('، ')}</p>` : ''}`;
};
const gate = (): string => {
  if (face === 'sail') return '';
  const draw = events.filter((e) => e.type === 'boon_drawn').map((e) => e.player ?? 0);
  return `<section class="gate-row ${face}">${uno(DECK_COLOR[face], null)}<p><b>${say(LIVE.draw, { color: COLOR_F[DECK_COLOR[face]] })}</b><small>${LIVE.drawMax}</small></p><span class="names">${draw.map((i) => who(i)).join('')}</span></section>`;
};
const attack = (): string => {
  const hit = events.find((e) => e.type === 'raiders_attack');
  if (!hit) return '';
  const before = data.raid.before;
  const lost = events.filter((e) => e.type === 'city_pillaged').map((e) => e.player ?? 0);
  const [f, d] = [hit.strength ?? 0, hit.defense ?? 0];
  return `<section class="attack"><div class="sea-road">${raidSteps(7)}</div><p class="versus"><span class="foe">${t('x.strength', { n: f })}</span><span class="scale" style="--part:${(d / (d + f)) * 100}%"></span><span class="ours">${t('x.defense', { n: d })}</span></p><p class="verdict">${LIVE.raidLost}</p><span class="names">${before.map((n, i) => who(i, `<span class="share">${icon('sword')}<b>${n}</b></span>`)).join('')}</span>${lost.map((i) => `<p class="loss">${who(i)}<b>${LIVE.loses}</b><small>${LIVE.weakest}</small></p>`).join('')}<p class="none">${LIVE.stands}</p></section>`;
};
const results = (): string =>
  `<section class="panel window ${view}"><header><b class="sum ${under(total)}" aria-label="${t('table.rolled', { n: total })}">${total}</b><span class="dice">${die(dice[0] ?? 1, true)}${die(dice[1] ?? 1)}${eventDie(face)}</span></header>${view === 'raid' ? attack() : gate()}${gains()}${button('primary main', LIVE.done)}</section>`;

// ---------- the notebook ----------
/** Our own drawing of a coloured card: no logo, no look of the real product. */
const SYMBOL: Readonly<Partial<Record<Face, string>>> = {
  skip: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/></svg>',
  reverse:
    '<svg viewBox="0 0 24 24"><path d="M7 20V6M3.500 9.500 7 5.500l3.500 4M17 4v14M13.500 14.500l3.500 4 3.500-4"/></svg>'.replaceAll(
      '.500',
      '.5',
    ),
};
function uno(color: CardColor, f: Face | null, cls = ''): string {
  const mark =
    f === null
      ? icon('boon')
      : (SYMBOL[f] ?? `<b class="${f === '6' || f === '9' ? 'same' : ''}">${f}</b>`);
  return `<span class="uno ${color} ${cls}" role="img" aria-label="${f === null ? COLOR_AR[color] : `${FACE_AR[f] ?? f} ${COLOR_AR[color]}`}">${mark}</span>`;
}
const pages = (on: number): string =>
  `<nav class="pages">${LIVE.pages.map((p, i) => `<button type="button" class="page-tab p${i}${i === on ? ' on' : ''}">${p}</button>`).join('')}</nav>`;
const sheet = (on: number, title: string, extra: string, body: string): string =>
  `<section class="panel book">${pages(on)}<div class="page"><header><h1>${title}</h1>${extra}</header>${body}</div></section>`;

const PLAYERS = 6;
const prep = (): string => {
  const p = packing('expansion', PLAYERS);
  const cards = Object.keys(PLAYING) as Card[];
  const bank = cards
    .map(
      (c) =>
        `<li>${goods(c)}<b class="name">${cardName(c)}</b><span class="ranks">${PLAYING[c].map((r) => `<span class="rank">${r}</span>`).join('')}</span><b class="n">${bankSupply(c, PLAYERS)}</b><span class="spare">${p.spare[c]}</span></li>`,
    )
    .join('');
  const aside = COLORS.map((c) => {
    const all = p.aside[c].reduce((n, x) => n + x.n, 0) === 25 * p.boxes;
    return `<li class="${c}"><b class="name">ال${COLOR_AR[c]}</b>${all ? `${uno(c, null)}<span>${LIVE.asideAll}</span>` : p.aside[c].map((x) => `<span class="out">${uno(c, x.face)}<small>×${x.n}</small></span>`).join('')}</li>`;
  }).join('');
  const swap = p.swaps[0];
  return sheet(
    0,
    LIVE.prepTitle,
    `<span class="segments"><button type="button" class="segment on">${t('mode.expansion')}</button><button type="button" class="segment">${t('mode.base')}</button></span><span class="segments"><button type="button" class="segment">2 إلى 4</button><button type="button" class="segment on">5 أو 6</button></span>`,
    `<div class="prep"><section><p class="need-big"><b>${p.decks}</b>${LIVE.decks}</p><ul class="bank"><li class="head"><span></span><span></span><span></span><small>${LIVE.bank}</small><small>${LIVE.spare}</small></li>${bank}</ul></section>
<section><p class="need-big"><b>${p.boxes}</b>${LIVE.boxes}</p><h3>${LIVE.aside}</h3><p class="hint">${say(LIVE.asideNote, { n: WILDS_PER_BOX * p.boxes })}</p><ul class="aside">${aside}</ul>${swap ? `<p class="swap">${uno(swap.color, swap.to)}<span>${say(LIVE.swap, { to: `${swap.to} ${COLOR_F[swap.color]}`, from: `«${FACE_AR[swap.from] ?? swap.from}»` })}</span><small class="review">${STATUS_AR.review}</small></p>` : ''}</section></div>`,
  );
};

const deckPage = (deck: Track, on: number): string => {
  const color = DECK_COLOR[deck];
  const entry = (id: BoonId, count: number): string => {
    const c = BOON_CARDS[id];
    const review = c.links.find((l) => l.status === 'review');
    const faces = [...new Set(c.links.map((l) => l.face))];
    return `<li class="entry"><span class="faces">${faces.map((f) => uno(color, f)).join('')}<small>×${count}</small></span><h3>${boonName(id)}</h3><p>${boonText(id)}</p><footer><span class="touch ${c.touches}">${TOUCHES_AR[c.touches]}</span>${review ? `<span class="review">${STATUS_AR.review}</span>` : ''}</footer>${review && cardPart(id, 'note') ? `<small class="note">${cardPart(id, 'note')}</small>` : ''}</li>`;
  };
  return sheet(
    on,
    `${LIVE.pages[on]}: ${trackName(deck)}`,
    `<label class="switch"><input type="checkbox"><span class="knob"></span><b>${LIVE.onlyReview}</b></label>`,
    `<ul class="entries">${BOONS.filter((b) => b.deck === deck)
      .map((b) => entry(b.id, b.count))
      .join('')}</ul>`,
  );
};

// ---------- the screen ----------
const spots: Partial<BoardData> =
  view === 'turn'
    ? { spots: s.spots.settlement }
    : view === 'setup'
      ? { spots: s.spots.setup }
      : { spots: [] };
const news = (): string => {
  const name = NAMES[s.current] ?? '';
  const [a, b] =
    view === 'setup'
      ? [LIVE.setupTurn, say(LIVE.setupStep, { n: 9, max: 12 })]
      : [LIVE.place, LIVE.rates];
  return `<p class="status" role="status" style="${vars(s.current)}"><b>${t('table.turn', { name })}</b><span>${a}</span><small>${b}</small></p>`;
};
const corner = (): string =>
  view === 'setup'
    ? `<p class="panel order">${LIVE.setupOrder}</p>${button('undo-btn', LIVE.undo, icon('undo'))}`
    : `<div class="result"><b class="total ${under(total)}" aria-label="${t('table.rolled', { n: total })}">${total}</b><span class="dice">${die(dice[0] ?? 1, true)}${die(dice[1] ?? 1)}${eventDie(face)}</span></div>${button(`primary ${view === 'turn' ? 'main' : ''}`, LIVE.end, '', view === 'gain' || view === 'raid' ? 'disabled' : '')}`;

export const live = (): string => {
  const open = view === 'gain' || view === 'raid';
  return `<div class="stage">
<main class="board-box">${boardSvg({ ...(s as unknown as BoardData), ...(open || view === 'turn' ? { rolled: total } : {}), ...spots }, { underline: true, label: t('table.board'), box: '-650 -620 1300 1240' })}</main>
<nav class="util">${iconButton('home', t('settings.menu'))}${iconButton('gear', t('hud.settings'))}</nav>
<nav class="side">${side('ship', t('hud.raiders'), `<b class="badge">${s.raiders}/7</b>`)}${side('log', LIVE.log)}${side('hammer', t('hud.costs'))}${side('crown', LIVE.growth)}${side('book', LIVE.book)}</nav>
${open || book ? '' : news()}
${view === 'setup' || book ? '' : tiles()}
<div class="dock"><div class="places">${NAMES.map((_, i) => chip(i)).join('')}</div>${corner()}</div>
${open ? results() : ''}${view === 'prep' ? prep() : ''}${view === 'blue' ? deckPage('council', 3) : ''}
${book ? `<button type="button" class="btn shut-book" aria-label="${LIVE.close}">${icon('close')}<span>${LIVE.close}</span></button>` : ''}
</div>`;
};
