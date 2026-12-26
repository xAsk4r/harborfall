import { COMBINED_VP_BONUS, SEA_MAPS } from '../engine';
import { ART_IMAGES } from '../render/artManifest';
import { confirmDialog, settingsDialog, tutorialDialog } from './dialogs';
import { button, h } from './dom';
import { expansionTutorial } from './raid';
import { mapDesc, mapName, t } from './i18n';
import { island } from './island';
import { MAP_IDS, mapPreview } from './mapPreview';
import { MENU_ISLAND, MENU_PIECES } from './menuIsland';
import type { Settings } from './model';
import { options, seal, toggle, tools } from './parts';
import { sky } from './sea';
import { seatName, tableGuide } from './table/words';

import './menu.css';

export type Level = 'easy' | 'normal' | 'hard';
export type Mode = 'base' | 'expansion';
export type Play = 'bots' | 'table';
const LEVELS: readonly Level[] = ['easy', 'normal', 'hard'];
const MODES: readonly Mode[] = ['base', 'expansion'];
const PLAYS: readonly Play[] = ['table', 'bots'];
const TABLE_SIZES = ['2', '3', '4', '5', '6'] as const;

/** The menu's last choices (the app stores them). */
export interface MenuPrefs {
  readonly mode: Mode;
  /** Levels for the three bot seats (1..3), in seat order. */
  readonly levels: readonly [Level, Level, Level];
  /** Chosen map; present only when the seafaring module is on. */
  readonly map?: string;
  /** Around a table unless it says `bots`. */
  readonly play?: Play;
}

/** A session of table mode that waits on this device. */
export interface SavedTable {
  readonly names: readonly string[];
  /** Whose turn it is. */
  readonly current: string;
}
export interface TableSetup {
  readonly names: readonly string[];
  readonly mode: Mode;
  readonly islands: boolean;
}

export interface MenuModel {
  /** Short description of the saved game, or null when there is none. */
  readonly saved: { readonly turn: number; readonly vp: number } | null;
  readonly corrupt: boolean;
  /** The game code did not load. */
  readonly failed?: boolean;
  /** `old` and `damaged` cannot be opened. What is stored stays until a new table starts. */
  readonly table: SavedTable | 'none' | 'old' | 'damaged';
  readonly showTutorial: boolean;
  readonly prefs: MenuPrefs;
  readonly settings: Settings;
  onNew(seed: number | null, tutorial: boolean, prefs: MenuPrefs): void;
  onContinue(): void;
  onNewTable(setup: TableSetup, prefs: MenuPrefs): void;
  onContinueTable(): void;
  onSettings(next: Settings): void;
  onReload(): void;
}

/** The three painted maps, with the points each one is won at. */
function mapPicker(current: string | undefined) {
  const maps = options({
    name: 'map',
    legend: t('menu.map'),
    values: MAP_IDS,
    value: current ?? (MAP_IDS[0] as string),
    label: mapName,
    text: mapDesc,
  });
  maps.el.id = 'maps';
  const targets = MAP_IDS.map((id) => {
    const card = maps.el.querySelector(`label[for="map-${id}"]`);
    const target = h('small', { cls: 'target', attrs: { id: `map-${id}-t` } });
    card?.prepend(mapPreview(id));
    card?.append(target);
    card?.querySelector('input')?.setAttribute('aria-describedby', `map-${id}-d map-${id}-t`);
    return [id, target] as const;
  });
  return {
    ...maps,
    setMode(m: Mode) {
      for (const [id, e] of targets)
        e.textContent = t('menu.mapTarget', {
          n: (SEA_MAPS[id]?.target ?? 0) + (m === 'expansion' ? COMBINED_VP_BONUS : 0),
        });
    },
  };
}

/** One level for all three opponents; the levels of single seats are advanced options. */
function levelPickers(levels: MenuPrefs['levels']) {
  const common = (l: readonly Level[]): Level | null =>
    l.every((x) => x === l[0]) ? (l[0] as Level) : null;
  const all = options({
    name: 'lvl',
    legend: t('menu.bots'),
    values: LEVELS,
    value: common(levels),
    label: (v) => t(`level.${v}`),
    kind: 'segment',
    onChange: (v) => seats.forEach((s) => s.set(v)),
  });
  const value = () => seats.map((s) => s.value()) as unknown as [Level, Level, Level];
  const seats = ([1, 2, 3] as const).map((n) =>
    options({
      name: `lvl${n}`,
      legend: t('menu.bot', { name: t(`player.${n}`) }),
      values: LEVELS,
      value: levels[n - 1] as Level,
      label: (v) => t(`level.${v}`),
      kind: 'segment',
      onChange: () => all.set(common(value())),
    }),
  );
  return { all: all.el, seats: seats.map((s) => s.el), value };
}

/** How many play at the table and what they are called, each beside the seal of their seat. */
function tableNames(saved: readonly string[]) {
  const inputs = Array.from({ length: 6 }, (_, i) =>
    h('input', {
      cls: 'field',
      aria: t('table.nameOf', { n: i + 1 }),
      attrs: {
        id: `tb-name-${i}`,
        value: saved[i] ?? seatName(i),
        maxlength: '16',
        autocomplete: 'off',
      },
    }),
  );
  const rows = inputs.map((input, i) => h('label', { cls: 'name-row' }, seal(i), input));
  const show = (n: string) => rows.forEach((r, i) => (r.hidden = i >= Number(n)));
  const count = options({
    name: 'tb-count',
    legend: t('table.players'),
    values: TABLE_SIZES,
    value: TABLE_SIZES.find((v) => Number(v) === saved.length) ?? '4',
    label: (v) => v,
    kind: 'segment',
    onChange: show,
  });
  show(count.value());
  return {
    el: h(
      'div',
      { cls: 'for-table' },
      h('p', { cls: 'hint', text: t('table.intro') }),
      count.el,
      h('div', { cls: 'names' }, ...rows),
    ),
    value: () =>
      inputs.slice(0, Number(count.value())).map((x, i) => x.value.trim() || seatName(i)),
  };
}

const notice = (text: string, more?: Node): HTMLElement =>
  h('div', { cls: 'notice', attrs: { role: 'alert' } }, h('p', { cls: 'error', text }), more);

/** The island behind the menu with three ships at sea. */
function hero(): HTMLElement {
  const ship = (id: 'ui-ship-red' | 'ui-ship-blue' | 'ui-ship-yellow') => {
    const img = h('img', { cls: `sail ${id}`, attrs: { src: ART_IMAGES[id], alt: '' } });
    img.addEventListener('error', () => img.remove());
    return img;
  };
  return h(
    'div',
    { cls: 'hero', attrs: { 'aria-hidden': 'true' } },
    island(MENU_ISLAND, { pieces: MENU_PIECES }),
    ship('ui-ship-red'),
    ship('ui-ship-blue'),
    ship('ui-ship-yellow'),
    sky(),
  );
}

/** Shown while the game code loads. */
export const loadingScreen = (): HTMLElement =>
  h(
    'div',
    { cls: 'loading on-sea', attrs: { role: 'status' } },
    h('img', { attrs: { src: ART_IMAGES['ui-ship-red'], alt: '' } }),
    h('h1', { text: t('app.title') }),
    h('p', { text: t('menu.loading') }),
  );

/** The menu greets only once; whoever comes back to it is brought there by `goTo`. */
let greeted = false;

/** Main menu. Static HTML only, so the first paint never waits for the game code. */
export function showMenu(host: HTMLElement, m: MenuModel): () => void {
  const saved = typeof m.table === 'object' ? m.table : null;
  const play = options({
    name: 'play',
    legend: t('menu.play'),
    values: PLAYS,
    // a game against bots that waits here shows itself, unless a table waits too
    value: m.prefs.play ?? (m.saved !== null && saved === null ? 'bots' : 'table'),
    label: (v) => t(v === 'bots' ? 'menu.vsBots' : 'table.title'),
    kind: 'segment',
    onChange: () => show(),
  });
  const mode = options({
    name: 'mode',
    legend: t('menu.mode'),
    values: MODES,
    value: m.prefs.mode,
    label: (v) => t(`mode.${v}`),
    text: (v) => t(`mode.${v}.desc`),
    onChange: () => show(),
  });
  const sea = toggle({
    id: 'sea',
    label: t('menu.sea'),
    text: t('menu.seaDesc'),
    on: m.prefs.map !== undefined,
    attrs: { 'aria-controls': 'maps' },
    onChange: () => show(),
  });
  const maps = mapPicker(m.prefs.map);
  const levels = levelPickers(m.prefs.levels);
  const tut = toggle({ id: 'tut', label: t('menu.tutorial'), on: m.showTutorial });
  const seed = h('input', {
    cls: 'field',
    attrs: {
      id: 'seed',
      type: 'text',
      dir: 'ltr',
      inputmode: 'numeric',
      pattern: '[0-9]*',
      autocomplete: 'off',
      'aria-describedby': 'seed-hint',
      maxlength: '9',
    },
  });
  const names = tableNames(saved?.names ?? []);
  const forBots = h(
    'div',
    { cls: 'for-bots' },
    maps.el,
    levels.all,
    tut.el,
    h(
      'details',
      { cls: 'bots' },
      h('summary', { text: t('menu.options') }),
      ...levels.seats,
      h(
        'div',
        { cls: 'seed-row' },
        h('label', { cls: 'lbl', attrs: { for: 'seed' }, text: t('menu.seed') }),
        seed,
        h('p', { cls: 'hint', attrs: { id: 'seed-hint' }, text: t('menu.seedHint') }),
      ),
    ),
  );

  const isTable = () => play.value() === 'table';
  const prefs = (): MenuPrefs => ({
    mode: mode.value(),
    levels: levels.value(),
    ...(sea.input.checked ? { map: maps.value() } : {}),
    play: play.value(),
  });
  const startTable = () =>
    m.onNewTable({ names: names.value(), mode: mode.value(), islands: sea.input.checked }, prefs());
  const start = () => {
    if (!isTable()) {
      const raw = seed.value.trim();
      m.onNew(/^\d+$/.test(raw) ? Number(raw) : null, tut.input.checked, prefs());
    } else if (saved === null) startTable();
    else
      confirmDialog({
        title: t('table.newGame'),
        text: t('table.newConfirm'),
        yes: t('table.newGame'),
        act: 'tb-new-yes',
        onYes: startTable,
      }).show();
  };

  /** The saved game first when there is one, then the button that starts a new one. */
  const actions = (cls: string, start: HTMLElement, resume: (() => void) | null, info: string) =>
    h(
      'div',
      { cls: `actions ${cls}` },
      resume
        ? button(t('menu.continue'), resume, 'btn primary big', {
            attrs: { id: cls === 'for-bots' ? 'btn-continue' : 'btn-continue-table' },
          })
        : null,
      resume ? h('p', { cls: 'on-sea', text: info }) : null,
      start,
    );
  const startButton = (label: string, first: boolean, attrs: Readonly<Record<string, string>>) =>
    h('button', {
      cls: first ? 'btn primary big' : 'btn big',
      text: label,
      aria: label,
      attrs: { type: 'submit', ...attrs },
    });
  const botActions = actions(
    'for-bots',
    startButton(t('menu.new'), m.saved === null, { id: 'btn-new' }),
    m.saved ? () => m.onContinue() : null,
    m.saved ? t('menu.continueInfo', { turn: m.saved.turn, vp: m.saved.vp }) : '',
  );
  const tableActions = actions(
    'for-table',
    startButton(t(saved ? 'table.newGame' : 'table.start'), saved === null, {
      'data-act': 'tb-start',
    }),
    saved ? () => m.onContinueTable() : null,
    saved ? t('table.turn', { name: saved.current }) : '',
  );

  /** A part of the sheet comes and goes; it unrolls when the player asked for it. */
  const unroll = (on: boolean, ...parts: readonly HTMLElement[]) => {
    for (const e of parts) {
      e.classList.toggle('unroll', on && (e.hidden ? drawn : e.classList.contains('unroll')));
      e.hidden = !on;
    }
  };
  let drawn = false;

  /** Shows the options of the chosen way to play; the choices of the other one are kept. */
  const show = () => {
    const table = isTable();
    root.dataset['play'] = table ? 'table' : 'bots';
    unroll(!table, forBots, botActions);
    unroll(table, names.el, tableActions);
    unroll(sea.input.checked, maps.el);
    maps.setMode(mode.value());
    // the points to win depend on the map at sea, so the mode texts drop them there
    for (const v of MODES) {
      const d = mode.el.querySelector(`#mode-${v}-d`);
      if (d) d.textContent = t(sea.input.checked ? `mode.${v}.descSea` : `mode.${v}.desc`);
    }
  };
  const guide = () => {
    const none = () => undefined;
    const at = mode.value();
    const map = sea.input.checked ? SEA_MAPS[maps.value()] : undefined;
    if (isTable()) tableGuide(at, none).show();
    else if (at === 'expansion')
      expansionTutorial(
        { target: map ? map.target + COMBINED_VP_BONUS : 13, sea: map !== undefined },
        none,
      );
    else
      tutorialDialog(
        { target: map ? map.target : 10, ...(map ? { sea: 'with' as const } : {}) },
        none,
      ).show();
  };

  let settings = m.settings;
  const title = t('app.title');
  const root = h(
    'main',
    { cls: 'menu' },
    hero(),
    h(
      'div',
      { cls: 'menu-side' },
      h(
        'header',
        { cls: 'brand on-sea' },
        h('h1', {
          cls: `title-line ${title.length <= 28 ? 't1' : title.length <= 60 ? 't2' : 't3'}`,
          text: title,
        }),
        h('p', { cls: 'tagline', text: t('app.tagline') }),
      ),
      h(
        'form',
        {
          cls: 'menu-form',
          attrs: { 'aria-label': t('menu.options') },
          on: {
            submit: (e) => {
              e.preventDefault();
              start();
            },
          },
        },
        h(
          'div',
          { cls: 'sheet panel' },
          m.failed
            ? notice(
                t('menu.failed'),
                button(t('menu.reload'), () => m.onReload(), 'btn small', {
                  attrs: { 'data-act': 'reload' },
                }),
              )
            : null,
          m.corrupt ? notice(t('menu.corrupt')) : null,
          m.table === 'old' ? notice(t('table.old')) : null,
          m.table === 'damaged' ? notice(t('table.unreadable')) : null,
          play.el,
          mode.el,
          sea.el,
          forBots,
          names.el,
        ),
        botActions,
        tableActions,
      ),
    ),
    tools({
      help: guide,
      settings: () =>
        settingsDialog(settings, {
          change: (next) => {
            settings = next;
            m.onSettings(next);
          },
        }).show(),
    }),
  );
  root.classList.toggle('first', !greeted);
  greeted = true;
  show();
  drawn = true;
  host.replaceChildren(root);
  return () => root.remove();
}
