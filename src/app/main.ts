import '@fontsource/tajawal/arabic-400.css';
import '@fontsource/tajawal/arabic-500.css';
import '@fontsource/tajawal/arabic-700.css';
import '@fontsource/tajawal/arabic-800.css';
import '@fontsource/tajawal/latin-400.css';
import '@fontsource/tajawal/latin-500.css';
import '@fontsource/tajawal/latin-700.css';
import '@fontsource/tajawal/latin-800.css';
import '../ui/fonts.css';
// the shared look first: screens refine it with rules of the same weight
import '../ui/base.css';
import '../ui/parts.css';
import '../ui/cards.css';
import '../ui/motion.css';

import { SEA_MAPS, victoryPoints } from '../engine';
import {
  goTo,
  loadingScreen,
  newTable,
  settled,
  setMotion,
  showMenu,
  showTable,
  startSea,
  t,
  type Settings,
  type Table,
} from '../ui';
import { sound } from '../render/sound';
import type { GameHandle } from './game';
import {
  loadGame,
  loadMenuPrefs,
  loadSettings,
  loadTable,
  saveMenuPrefs,
  saveSettings,
  saveTable,
  tutorialSeen,
  type GameConfig,
  type Restored,
} from './save';

document.title = t('app.title');

const params = new URLSearchParams(location.search);
const root = document.getElementById('app') as HTMLElement;
const dev = params.has('dev');
// there are no sound files yet: this is how a test hears which effects would have played
if (dev) {
  const heard: string[] = [];
  Object.assign(window, { __sfx: heard });
  sound.on((id) => heard.push(id));
}
let game: GameHandle | null = null;
const applyMotion = (s: Settings): void =>
  setMotion({ speed: s.speed, skip: params.has('still') || s.skip });
applyMotion(loadSettings());
const sea = startSea();

const randomSeed = (): number => Math.floor(Math.random() * 1_000_000_000);

type GameMode = 'base' | 'expansion';
/** What the game is played with: the rules mode and, at sea, the map. */
interface Setup {
  readonly mode: GameMode;
  readonly map?: string;
}

async function begin(
  seed: number,
  restored: Restored | null,
  tutorial: boolean,
  config?: GameConfig,
  chosen: Setup = { mode: 'base' },
): Promise<void> {
  const map = restored ? restored.state.board.map : chosen.map;
  const setup: Setup = {
    mode: restored?.state.mode ?? chosen.mode,
    ...(map === undefined ? {} : { map }),
  };
  const loading = loadingScreen();
  await goTo('in', () => {
    game?.destroy();
    game = null;
    sea.asleep(false);
    root.replaceChildren(loading);
  });
  try {
    // the Pixi renderer and the bots load only now, so the menu paints without them
    const { startGame } = await import('./game');
    // the game measures itself on the page, so it is built there, out of sight
    const stage = document.createElement('div');
    stage.className = 'stage building';
    root.append(stage);
    const settings = loadSettings();
    game = await startGame({
      host: stage,
      seed,
      restored,
      ...setup,
      ...(config ? { config } : {}),
      tutorial,
      settings: params.has('still') ? { ...settings, skip: true } : settings,
      human: params.has('demo') ? null : 0,
      dev,
      // the ship first arrives on the loading screen, however quick the computer is
      onReady: async () => {
        await settled();
        await goTo('in', () => {
          loading.remove();
          stage.classList.remove('building');
          sea.asleep(true);
        });
      },
      onMenu: () => showMainMenu(),
      onAgain: () => void begin(randomSeed(), null, false, restored?.config ?? config, setup),
    });
  } catch (e) {
    console.error(e);
    showMainMenu(true);
  }
}

/** The tabletop session is saved after every change, so it survives a reload. */
const openTable = (table: Table, fresh: boolean): void =>
  void goTo('in', () => layTable(table, fresh));

function layTable(table: Table, fresh: boolean): void {
  showTable(root, {
    table,
    fresh,
    rng: Math.random,
    settings: loadSettings(),
    save: saveTable,
    changeSettings,
    exit: () => showMainMenu(),
    restart: () => {
      saveTable(null);
      saveMenuPrefs({ ...loadMenuPrefs(), play: 'table' });
      showMainMenu();
    },
  });
}

const changeSettings = (next: Settings): void => {
  saveSettings(next);
  applyMotion(next);
};

const showMainMenu = (failed = false): void => void goTo('out', () => menu(failed));

function menu(failed: boolean): void {
  game?.destroy();
  game = null;
  sea.asleep(false);
  const { restored, present } = loadGame();
  const stored = loadTable();
  showMenu(root, {
    saved: restored
      ? { turn: restored.state.turnNumber, vp: victoryPoints(restored.state, 0) }
      : null,
    corrupt: present && restored === null,
    failed,
    table: stored.table
      ? {
          names: stored.table.seats.map((s) => s.name),
          current: stored.table.seats[stored.table.current]?.name ?? '',
        }
      : stored.present
        ? 'unreadable'
        : 'none',
    showTutorial: !tutorialSeen(),
    prefs: loadMenuPrefs(),
    settings: loadSettings(),
    onNew: (seed, tutorial, prefs) => {
      saveMenuPrefs(prefs);
      void begin(
        seed ?? randomSeed(),
        null,
        tutorial,
        { levels: ['normal', ...prefs.levels] },
        prefs,
      );
    },
    onContinue: () => restored && void begin(restored.seed, restored, false),
    onNewTable: (setup, prefs) => {
      saveMenuPrefs(prefs);
      const table = newTable(setup.names, setup.mode, Math.random, setup.islands);
      saveTable(table);
      openTable(table, true);
    },
    onContinueTable: () => stored.table && openTable(stored.table, false),
    onSettings: changeSettings,
    onReload: () => location.reload(),
  });
}

// ?demo plays four bots; ?mode=expansion picks the mode and ?map=<id> a seafaring map
const demoMode: GameMode = params.get('mode') === 'expansion' ? 'expansion' : 'base';
const demoMap = params.get('map');
if (params.has('demo'))
  void begin(Number(params.get('seed') ?? 1) || 1, null, false, undefined, {
    mode: demoMode,
    ...(demoMap !== null && Object.hasOwn(SEA_MAPS, demoMap) ? { map: demoMap } : {}),
  });
else menu(false);
