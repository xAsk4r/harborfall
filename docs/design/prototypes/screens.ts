// Four screens, one DOM each. Both directions use exactly this markup; where things sit, what they
// are made of and how cards look comes only from the direction's three CSS files.
import type { BoonId, Track } from '../../../src/engine';
import { GAME_TITLE } from '../../../src/config';
import { ART_IMAGES } from '../../../src/render/artManifest';
import { playerName, t, trackName } from '../../../src/ui/i18n';
import { old } from './words';
import { art, boardSvg, fromTable, type BoardData } from './board';
import fixture from './fixture.json';
import {
  BUILDS,
  boonCard,
  buildTile,
  button,
  die,
  eventDie,
  goodsCard,
  icon,
  iconButton,
  levels,
  raidScene,
  raidSteps,
  seal,
  stat,
  trackPic,
  trackRow,
} from './parts';

const { game } = fixture;
/** ?stress=1: the longest names and a long title, to see that nothing breaks. */
const stress = new URLSearchParams(location.search).has('stress');
const table = stress
  ? {
      ...fixture.table,
      dice: { a: 2, b: 4, event: 'sail' },
      seats: fixture.table.seats.map((s) => ({ ...s, name: 'القبطان عبدالملك', last: 6 })),
    }
  : fixture.table;
const title = stress ? `${GAME_TITLE} ${GAME_TITLE}` : GAME_TITLE;
/** Three title sizes by length, so a title of any length keeps its place. */
const titleStep = title.length <= 28 ? 't1' : title.length <= 60 ? 't2' : 't3';
const same = (n: number): string => (n === 6 || n === 9 ? 'same' : '');
const TRACKS: readonly Track[] = ['commerce', 'council', 'academy'];
const gameBoard: BoardData = game as BoardData;
const seat = (i: number) => playerName(i as 0);

const util = `<nav class="util">${iconButton('home', t('settings.menu'))}${iconButton('help', t('tut.title'))}${iconButton('gear', t('hud.settings'))}</nav>`;

const choice = (name: string, on: boolean, title: string, text: string): string =>
  `<label class="choice${on ? ' on' : ''}"><input type="radio" name="${name}" ${on ? 'checked' : ''}><b>${title}</b><small>${text}</small></label>`;
const segment = (name: string, on: boolean, title: string): string =>
  `<label class="segment${on ? ' on' : ''}"><input type="radio" name="${name}" ${on ? 'checked' : ''}><span>${title}</span></label>`;

export const menu = (): string => `
<header class="brand"><h1 class="${titleStep}">${title}</h1><p>${t('app.tagline')}</p></header>
<div class="hero" aria-hidden="true">${boardSvg(gameBoard, { label: '' })}
  <img class="sail s0" src="${art('cut-ship-red')}" alt=""><img class="sail s1" src="${art('cut-ship-blue')}" alt=""><img class="sail s2" src="${art('cut-ship-yellow')}" alt=""><img class="rose" src="${art('cut-rose')}" alt=""></div>
<form class="options sheet">
  <fieldset><legend>${t('menu.mode')}</legend><div class="choices">
    ${choice('mode', false, t('mode.base'), t('mode.base.desc'))}
    ${choice('mode', true, t('mode.expansion'), t('mode.expansion.desc'))}</div></fieldset>
  <label class="switch"><input type="checkbox"><span class="knob"></span><b>${t('menu.sea')}</b><small>${t('menu.seaDesc')}</small></label>
  <fieldset class="line"><legend>${t('menu.bots')}</legend><div class="segments">${segment('bots', false, t('level.easy'))}${segment('bots', true, t('level.normal'))}${segment('bots', false, t('level.hard'))}</div></fieldset>
  <details><summary>${t('menu.options')}</summary></details>
</form>
<div class="dock">
  ${button('primary main', t('menu.new'))}
  ${button('second', 'لعب على الطاولة مع الأصحاب')}
</div>
${util}`;

const player = (i: number): string => {
  const p = game.players[i];
  if (!p) return '';
  return `<li class="player" style="--c:var(--seat-${i});--d:var(--seat-${i}-d)">${seal(i)}<b class="who">${seat(i)}</b><b class="vp" aria-label="${t('hud.points', { n: p.vp })}">${p.vp}</b><span class="stats">${stat('cards', p.cards, t('hud.cards', { n: p.cards }))}${stat('boon', p.boons, t('x.oppBoons', { n: p.boons }))}${stat('shield', p.strength, t('x.oppStrength', { n: p.strength }))}</span><span class="mini">${TRACKS.map((k, j) => levels(p.levels[j] ?? 0, k)).join('')}</span></li>`;
};

export const bots = (): string => {
  const have: Record<string, number> = { ...game.hand, ...game.commodities };
  const me = game.players[0];
  const cards = [...Object.entries(game.hand), ...Object.entries(game.commodities)];
  const dice = game.dice ?? [1, 3];
  return `
<main class="board-box">${boardSvg(gameBoard, { label: t('board.label') })}</main>
<ul class="players panel" aria-label="${t('hud.playersLabel')}">${[1, 2, 3].map(player).join('')}</ul>
<div class="turn"><b>${t('hud.turn', { n: game.turn })}</b></div>
${util}
<button type="button" class="log panel" aria-label="${t('hud.logTitle')}">${icon('log')}<span>${t('log.produced', { name: seat(2), n: 2, res: t('res.wool') })}</span><span>${t('log.dice', { name: seat(0), a: dice[0] ?? 1, b: dice[1] ?? 3, sum: (dice[0] ?? 1) + (dice[1] ?? 3) })}</span></button>
<section class="raid panel" aria-label="${t('x.meterAria', { pos: game.raiders, s: game.strength, d: game.defense })}">${raidScene(game.raiders)}${raidSteps(game.raiders)}<p class="versus"><span class="foe">${t('x.strength', { n: game.strength })}</span><span class="scale" style="--part:${(game.defense / (game.defense + game.strength)) * 100}%"></span><span class="ours">${t('x.defense', { n: game.defense })}</span></p></section>
<section class="tracks panel" aria-label="${t('x.chart')}"><h2>${t('x.chart')}</h2>${game.tracks.map((k) => trackRow(k.track as Track, k.level, k.cost, have[k.commodity] ?? 0)).join('')}</section>
<nav class="tabs"><b class="on">${t('hud.costsTitle')}</b><span>${t('x.chartToggle')}</span><span>${t('hud.log')}</span></nav>
<div class="dock">
  <div class="me" style="--c:var(--seat-0);--d:var(--seat-0-d)">${seal(0)}<b class="who">${seat(0)} (${t('hud.you')})</b><b class="vp">${me?.vp ?? 0}</b><small>${t('score.total', { n: me?.vp ?? 0, max: 13 })}</small></div>
  <div class="hand" aria-label="${t('hud.hand')}"><div class="fan goods-fan">${cards.map(([id, n]) => goodsCard(id, n)).join('')}</div><div class="fan boon-fan">${game.boons.map((b) => boonCard(b as BoonId)).join('')}</div></div>
  <div class="build" aria-label="${t('hud.actionsLabel')}">${BUILDS.map((b) => buildTile(b, have)).join('')}</div>
  <div class="dice" aria-label="${t('hud.dice', { a: dice[0] ?? 1, b: dice[1] ?? 3 })}">${die(dice[0] ?? 1, true)}${die(dice[1] ?? 3)}</div>
  <p class="status" role="status">${t('status.main')}</p>
  ${button('primary main', t('hud.endTurn'))}
</div>`;
};

export const tabletop = (): string => {
  const total = table.dice.a + table.dice.b;
  const tab = (i: number) => {
    const s = table.seats[i];
    if (!s) return '';
    return `<button type="button" class="place${table.current === i ? ' current' : ''}" style="--c:var(--seat-${i});--d:var(--seat-${i}-d)" aria-label="${old('open', { name: s.name })}">${seal(i)}<b class="who">${s.name}</b><span class="last ${table.current === i ? '' : 'old'}"><b class="${same(s.last)}">${s.last}</b></span></button>`;
  };
  return `
<main class="board-box">${boardSvg({ ...fromTable(table.board), rolled: total }, { underline: true, label: t('table.board') })}</main>
<div class="far">${[1, 3].map(tab).join('')}</div>
<div class="near">${[0, 2].map(tab).join('')}</div>
<section class="raid panel" aria-label="${t('table.sail', { n: table.raiders, max: 7 })}">${raidScene(table.raiders)}${raidSteps(table.raiders)}<p class="note">${t('table.sail', { n: table.raiders, max: 7 })}</p></section>
${util}
<div class="dock">
  <p class="turn"><b>${t('table.turn', { name: table.seats[table.current]?.name ?? '' })}</b></p>
  <div class="dice">${die(table.dice.a, true)}${die(table.dice.b)}${eventDie()}</div>
  <div class="total" role="status" aria-label="${t('table.rolled', { n: total })}"><b class="${same(total)}">${total}</b><b class="across ${same(total)}" aria-hidden="true">${total}</b></div>
  ${button('primary main', old('next'))}
  ${button('second small', t('table.newGame'))}
  <button type="button" class="btn icon-btn zoom" aria-label="${t('table.hidePanel')}">${icon('expand')}</button>
</div>`;
};

const SLICE = ['100%', '100%', '75%', '50%', '25%', '0'];
const stepper = (label: string, n: number, max: number): string =>
  `<span class="stepper"><button type="button" class="btn icon-btn" aria-label="${t('table.less')} ${label}" ${n <= 0 ? 'disabled' : ''}>${icon('minus')}</button><output>${n}</output><button type="button" class="btn icon-btn" aria-label="${t('table.more')} ${label}" ${n >= max ? 'disabled' : ''}>${icon('plus')}</button></span>`;

export const personal = (): string => {
  const s = table.seats[0];
  if (!s) return '';
  return `
<header class="head" style="--c:var(--seat-0);--d:var(--seat-0-d)">${seal(0)}<h1 class="${s.name.length > 8 ? 'long' : ''}">${s.name}</h1></header>
<div class="points"><b>${t('table.vp')}</b>${stepper(t('table.vp'), s.vp, 30)}</div>
<section class="growth"><h2>${t('x.chart')}</h2>${TRACKS.map((k) => {
    const n = s.levels[k];
    return `<div class="wing ${k}"><span class="arch" style="background-image:url(${ART_IMAGES[`improve-${k}`]});background-position:0 ${SLICE[n] ?? '0'}"></span>${trackPic(k)}<b class="track-name">${trackName(k)}</b>${levels(n, k)}${stepper(trackName(k), n, 5)}${button('small draw', old('draw', { track: trackName(k) }), icon('boon'))}</div>`;
  }).join('')}</section>
<section class="hold"><h2>${old('boons')} <small>${t('x.boonCount', { n: s.boons.length, max: 4 })}</small></h2><div class="cards">${s.boons
    .map((b) => boonCard(b as BoonId, button('small use', old('drop'))))
    .join('')}<span class="card empty-card" aria-hidden="true"></span></div></section>
<div class="dock">${button('primary main', t('dlg.close'), icon('close'))}</div>
${util}`;
};
