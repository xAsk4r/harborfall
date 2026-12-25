// Table mode in direction A after the owner's notes of 2026-12-25: the map is the screen, players sit
// in one strip at the bottom, and everything else is a sheet that opens and folds.
// ?open=player|develop|raid|costs|cards  &fold=1  &around=1  &seats=6  &stress=1
import { BOONS, BUILD_COSTS, type BoonId, type Track } from '../../../src/engine';
import { ACTIVATE_COST, KNIGHT_COST, RAMPART_COST } from '../../../src/engine/expansion/types';
import { ART_IMAGES } from '../../../src/render/artManifest';
import { boonName, boonText, t, trackName } from '../../../src/ui/i18n';
import { buildBoard } from '../../../src/ui/table/model';
import { boardSvg, fromTable } from './board';
import fixture from './fixture.json';
import { BOON_LINKS, DECK_COLOR } from './links';
import {
  boonCard,
  button,
  die,
  eventDie,
  goods,
  icon,
  iconButton,
  levels,
  price,
  raidScene,
  raidSteps,
  seal,
  trackPic,
  type Icon,
} from './parts';
import { NEW_WORDS } from './words';

const q = new URLSearchParams(location.search);
export const tableOpen = q.get('open') ?? '';
const fold = q.has('fold');
const around = q.has('around');
const big = q.get('seats') === '6';
const stress = q.has('stress');
export const tableClass = [
  tableOpen && `open-${tableOpen}`,
  fold && 'fold',
  // folded, everyone shares the one bottom strip
  around && !fold && 'around',
  big && 'big',
]
  .filter(Boolean)
  .join(' ');

const TRACKS: readonly Track[] = ['commerce', 'council', 'academy'];
const COM = { commerce: 'fabric', council: 'ingot', academy: 'scroll' } as const;
const same = (n: number): string => (n === 6 || n === 9 ? 'same' : '');

interface SampleSeat {
  readonly name: string;
  readonly vp: number;
  readonly levels: Readonly<Record<Track, number>>;
  readonly boons: readonly string[];
}
const sample = (name: string, vp: number, a: number, b: number, c: number): SampleSeat => ({
  name,
  vp,
  levels: { commerce: a, council: b, academy: c },
  boons: ['canal_works', 'envoy', 'trade_winds'],
});
const names = fixture.table.seats.map((s) => s.name);
const seats: readonly SampleSeat[] = [
  sample(names[0] ?? '', 6, 3, 1, 2),
  sample(names[1] ?? '', 4, 1, 0, 2),
  sample(names[2] ?? '', 9, 2, 4, 1),
  sample(names[3] ?? '', 5, 0, 2, 2),
  ...(big ? [sample('ليان', 7, 2, 2, 0), sample('ناصر', 3, 1, 1, 0)] : []),
].map((s) => (stress ? { ...s, name: 'القبطان عبدالملك', vp: s.vp + 10 } : s));

/** The same shuffle on every load, so pictures stay comparable. */
const seeded = (): (() => number) => {
  let s = 11;
  return () => ((s = (s * 48271) % 2147483647) - 1) / 2147483646;
};
const board = big ? buildBoard(6, seeded()) : fixture.table.board;
const dice = big
  ? { a: 3, b: 6, event: 'council' as const }
  : { a: 2, b: 6, event: 'sail' as const };
const total = dice.a + dice.b;
const current = 0;
/** Who just received a card from the event gate. */
const received: readonly number[] = big ? [2, 3] : [];
const raiders = fixture.table.raiders;

const vars = (i: number): string =>
  `--c:var(--seat-${i});--d:var(--seat-${i}-d);--fill:var(--seat-${i}-f);--on:var(--seat-${i}-on)`;

const chip = (s: SampleSeat, i: number): string => {
  const cls = [
    'place',
    i === current && 'current',
    i % 2 === 1 && 'odd',
    (tableOpen === 'player' || tableOpen === 'develop') && i === 2 && 'picked',
  ];
  return `<button type="button" class="${cls.filter(Boolean).join(' ')}" style="${vars(i)};--slot:${(i - 1) / 2}" aria-label="${s.name}، ${t('hud.points', { n: s.vp })}">${seal(i)}<b class="who">${s.name}</b><b class="score ${same(s.vp)}">${s.vp}</b>${received.includes(i) ? `<span class="got">${icon('boon')}</span>` : ''}</button>`;
};

const side = (id: string, i: Icon, label: string, extra = ''): string =>
  `<button type="button" class="btn side-btn" aria-expanded="${tableOpen === id}">${icon(i)}<span>${label}</span>${extra}</button>`;

const shut = iconButton('close', t('dlg.close')).replace('icon-btn', 'icon-btn shut');
const stepper = (label: string, n: number, max: number): string =>
  `<span class="stepper"><button type="button" class="btn icon-btn" aria-label="${t('table.less')} ${label}" ${n <= 0 ? 'disabled' : ''}>${icon('minus')}</button><output>${n}</output><button type="button" class="btn icon-btn" aria-label="${t('table.more')} ${label}" ${n >= max ? 'disabled' : ''}>${icon('plus')}</button></span>`;

const seatHead = (i: number, extra = ''): string =>
  `<header class="seat-head" style="${vars(i)}">${seal(i)}<h2>${seats[i]?.name ?? ''}</h2>${extra}${shut}</header>`;

/** Anyone may look: points and city levels lie open on a real table too. Cards never show here. */
const player = (i: number): string => {
  const s = seats[i];
  if (!s) return '';
  return `<section class="drawer panel player-sheet">${seatHead(i, `<button type="button" class="btn icon-btn pen" aria-label="${NEW_WORDS.rename}" title="${NEW_WORDS.rename}">${icon('pen')}</button>`)}
<p class="row"><b>${t('table.vp')}</b><b class="big-n">${s.vp}</b></p>
${TRACKS.map((k) => `<p class="row ${k}">${trackPic(k)}<b class="track-name">${trackName(k)}</b>${levels(s.levels[k], k)}</p>`).join('')}
${button('small secret', t('table.open', { name: s.name }), icon('cards'))}</section>`;
};

const develop = (i: number): string => {
  const s = seats[i];
  if (!s) return '';
  return `<section class="drawer panel develop-sheet">${seatHead(i)}<p class="hint">${NEW_WORDS.pickSeat}</p>
<p class="row"><b>${t('table.vp')}</b>${stepper(t('table.vp'), s.vp, 30)}</p>
${TRACKS.map((k) => `<p class="row ${k}">${trackPic(k)}<span class="track-text"><b class="track-name">${trackName(k)}</b>${levels(s.levels[k], k)}</span>${stepper(trackName(k), s.levels[k], 5)}</p>`).join('')}</section>`;
};

const raid = (): string =>
  `<section class="drawer panel raid"><header><h2>${t('x.meter')}</h2>${shut}</header>${raidScene(raiders)}${raidSteps(raiders)}<p class="note">${t('table.sail', { n: raiders, max: 7 })}</p></section>`;

const costs = (): string => {
  const row = (label: string, need: Readonly<Record<string, number>>) =>
    `<li><span>${label}</span>${price(Object.fromEntries(Object.entries(need).filter(([, n]) => n > 0)))}</li>`;
  return `<section class="drawer panel costs"><header><h2>${t('hud.costsTitle')}</h2>${shut}</header><ul>
${row(t('hud.costsRoad'), BUILD_COSTS.road)}${row(t('hud.costsSettlement'), BUILD_COSTS.settlement)}${row(t('hud.costsCity'), BUILD_COSTS.city)}
${row(t('x.costKnight'), KNIGHT_COST)}${row(t('x.costActivate'), ACTIVATE_COST)}${row(t('x.costRampart'), RAMPART_COST)}</ul>
<h2>${t('x.chart')}</h2><p class="rule">${NEW_WORDS.ladder}</p><ul class="trio">${TRACKS.map((k) => `<li class="${k}"><b class="track-name">${trackName(k)}</b>${goods(COM[k])}</li>`).join('')}</ul>
<h2>${NEW_WORDS.events}</h2><p class="rule">${t('table.seven')}</p><p class="rule">${t('table.raid')}</p></section>`;
};

const FACES: Readonly<Record<string, string>> = { skip: '⊘', reverse: '⇄' };
const linkChips = (id: BoonId, deck: Track): string =>
  BOON_LINKS[id]
    .map(
      ([f]) =>
        `<b class="pack ${DECK_COLOR[deck]}"><span class="${same(Number(f))}">${FACES[f] ?? f}</span></b>`,
    )
    .join('');
const reference = (deck: Track): string =>
  `<section class="drawer panel deck"><header><h2>${t('table.boons')}</h2><nav class="segments">${TRACKS.map((k) => `<button type="button" class="segment ${k}${k === deck ? ' on' : ''}">${trackName(k)}</button>`).join('')}</nav>${shut}</header><ul class="ref">${BOONS.filter(
    (b) => b.deck === deck,
  )
    .map(
      (b) =>
        `<li class="${deck}"><span class="packs">${linkChips(b.id, deck)}</span><h3>${boonName(b.id)}</h3><small>×${b.count}</small><p>${boonText(b.id)}</p></li>`,
    )
    .join('')}</ul><p class="hint">مسودة: أرقام الورق البديل لم تُعتمد بعد</p></section>`;

const sheet = (): string =>
  tableOpen === 'player'
    ? player(2)
    : tableOpen === 'develop'
      ? develop(2)
      : tableOpen === 'raid'
        ? raid()
        : tableOpen === 'costs'
          ? costs()
          : tableOpen === 'cards'
            ? reference('council')
            : '';

const news =
  dice.event === 'sail'
    ? t('table.sail', { n: raiders, max: 7 })
    : t('table.event', { track: trackName(dice.event) });

export const tabletopA = (): string => `
<main class="board-box">${boardSvg({ ...fromTable(board), rolled: total }, { underline: true, label: t('table.board') })}</main>
<nav class="util">${iconButton('home', t('settings.menu'))}${iconButton('help', t('tut.title'))}${iconButton('gear', t('hud.settings'))}</nav>
<nav class="side">${side('raid', 'ship', t('hud.raiders'), `<b class="badge">${raiders}/7</b>`)}${side('costs', 'hammer', t('hud.costs'))}${side('cards', 'cards', NEW_WORDS.cards)}<button type="button" class="btn side-btn zoom">${icon('expand')}<span>${fold ? NEW_WORDS.showTools : t('table.hidePanel')}</span></button></nav>
${sheet()}
<p class="status" role="status" style="${vars(current)}"><b>${t('table.turn', { name: seats[current]?.name ?? '' })}</b><span>${news}</span></p>
<div class="dock">
  <div class="places">${seats.map(chip).join('')}</div>
  <button type="button" class="btn grow" aria-expanded="${tableOpen === 'develop'}">${icon('crown')}<span>${t('x.chartToggle')}</span></button>
  <div class="result"><b class="total ${same(total)}" aria-label="${t('table.rolled', { n: total })}">${total}</b><span class="dice">${die(dice.a, true)}${die(dice.b)}${eventDie(dice.event)}</span></div>
  ${button('primary main', t('table.next'))}
</div>`;

/** Behind the hand-over cover: secret cards only. Points and levels moved to the open sheets. */
export const personalA = (): string => {
  const s = seats[0];
  if (!s) return '';
  return `
<section class="sheet secret-sheet" style="${vars(0)}">
<header class="head">${seal(0)}<h1 class="${s.name.length > 8 ? 'long' : ''}">${s.name}</h1><p>${t('table.boons')} <small>${t('x.boonCount', { n: s.boons.length, max: 4 })}</small></p></header>
<div class="cards">${s.boons.map((b) => boonCard(b as BoonId, button('small use', t('table.drop')))).join('')}<span class="card empty-card" aria-hidden="true"></span></div>
<div class="draws">${TRACKS.map((k) => `<button type="button" class="btn small draw ${k}"><img src="${ART_IMAGES[`icon-${COM[k]}`]}" alt="" class="goods"><span>${t('table.draw', { track: trackName(k) })}</span></button>`).join('')}</div>
</section>
<div class="dock">${button('primary main', t('dlg.close'), icon('close'))}</div>`;
};
