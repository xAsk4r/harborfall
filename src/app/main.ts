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
  loadingScreen,
  newTable,
  setMotion,
  showMenu,
  showTable,
  t,
  type Settings,
  type Table,
} from '../ui';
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
let game: GameHandle | null = null;
const applyMotion = (s: Settings): void =>
  setMotion({ speed: s.speed, skip: params.has('still') || s.skip });
applyMotion(loadSettings());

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
  root.replaceChildren(loadingScreen());
  try {
    // the Pixi renderer and the bots load only now, so the menu paints without them
    const { startGame } = await import('./game');
    root.replaceChildren();
    const settings = loadSettings();
    game = await startGame({
      host: root,
      seed,
      restored,
      ...setup,
      ...(config ? { config } : {}),
      tutorial,
      settings: params.has('still') ? { ...settings, skip: true } : settings,
      human: params.has('demo') ? null : 0,
      dev,
      onMenu: () => showMainMenu(),
      onAgain: () => void begin(randomSeed(), null, false, restored?.config ?? config, setup),
    });
  } catch (e) {
    console.error(e);
    showMainMenu(true);
  }
}

/** The tabletop session is saved after every change, so it survives a reload. */
function openTable(table: Table): void {
  showTable(root, {
    table,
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

function showMainMenu(failed = false): void {
  game?.destroy();
  game = null;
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
      openTable(table);
    },
    onContinueTable: () => stored.table && openTable(stored.table),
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
else showMainMenu();
