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

import { SEA_MAPS, startTable, victoryPoints, type TableSession } from '../engine';
import {
  goTo,
  loadingScreen,
  settled,
  setMotion,
  showMenu,
  startSea,
  t,
  type Settings,
} from '../ui';
import { sound } from '../render/sound';
import type { GameHandle } from './game';
import {
  clearTable,
  loadGame,
  loadMenuPrefs,
  loadSettings,
  loadTableSession,
  saveMenuPrefs,
  saveSettings,
  saveTableSession,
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
  await lay(async (host, onReady) => {
    // the Pixi renderer and the bots load only now, so the menu paints without them
    const { startGame } = await import('./game');
    const settings = loadSettings();
    return startGame({
      host,
      seed,
      restored,
      ...setup,
      ...(config ? { config } : {}),
      tutorial,
      settings: params.has('still') ? { ...settings, skip: true } : settings,
      human: params.has('demo') ? null : 0,
      dev,
      onReady,
      onMenu: () => showMainMenu(),
      onAgain: () => void begin(randomSeed(), null, false, restored?.config ?? config, setup),
    });
  });
}

/** The loading screen, and behind it the game; both kinds of game come in the same way. */
async function lay(
  build: (host: HTMLElement, onReady: () => Promise<void>) => Promise<GameHandle>,
): Promise<void> {
  const loading = loadingScreen();
  await goTo('in', () => {
    game?.destroy();
    game = null;
    sea.asleep(false);
    root.replaceChildren(loading);
  });
  try {
    // the game measures itself on the page, so it is built there, out of sight
    const stage = document.createElement('div');
    stage.className = 'stage building';
    root.append(stage);
    game = await build(stage, async () => {
      // the ship first arrives on the loading screen, however quick the computer is
      await settled();
      await goTo('in', () => {
        loading.remove();
        stage.classList.remove('building');
        sea.asleep(true);
      });
    });
  } catch (e) {
    console.error(e);
    showMainMenu(true);
  }
}

/** The tabletop session is saved after every change, so it survives a reload. */
const beginTable = (session: TableSession, fresh: boolean): Promise<void> =>
  lay(async (host, onReady) => {
    const { openTable } = await import('./table');
    const settings = loadSettings();
    return openTable({
      host,
      session,
      fresh,
      settings: params.has('still') ? { ...settings, skip: true } : settings,
      dev,
      onReady,
      changeSettings,
      onMenu: () => showMainMenu(),
      onRestart: () => {
        clearTable();
        saveMenuPrefs({ ...loadMenuPrefs(), play: 'table' });
        showMainMenu();
      },
    });
  });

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
  const { session, problem } = loadTableSession();
  showMenu(root, {
    saved: restored
      ? { turn: restored.state.turnNumber, vp: victoryPoints(restored.state, 0) }
      : null,
    corrupt: present && restored === null,
    failed,
    table: session
      ? { names: session.names, current: session.names[session.state.current] ?? '' }
      : (problem ?? 'none'),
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
      // from here on the stored table is this one, whatever stood there before
      clearTable();
      const table = startTable({ seed: randomSeed(), ...setup });
      saveTableSession(table);
      void beginTable(table, true);
    },
    onContinueTable: () => session && void beginTable(session, false),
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
