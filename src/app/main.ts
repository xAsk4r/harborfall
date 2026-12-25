import '@fontsource/tajawal/arabic-400.css';
import '@fontsource/tajawal/arabic-500.css';
import '@fontsource/tajawal/arabic-700.css';
import '@fontsource/tajawal/arabic-800.css';
import '@fontsource/tajawal/latin-400.css';
import '@fontsource/tajawal/latin-500.css';
import '@fontsource/tajawal/latin-700.css';
import '@fontsource/tajawal/latin-800.css';
import '../ui/fonts.css';
import '../ui/base.css';

import { SEA_MAPS, victoryPoints } from '../engine';
import { parseTable, setMotion, showMenu, showTable, t, type Table } from '../ui';
import type { GameHandle } from './game';
import {
  loadGame,
  loadMenuPrefs,
  loadSettings,
  saveMenuPrefs,
  tutorialSeen,
  type GameConfig,
  type Restored,
} from './save';

document.title = t('app.title');

const params = new URLSearchParams(location.search);
const root = document.getElementById('app') as HTMLElement;
const dev = params.has('dev');
let game: GameHandle | null = null;
setMotion({ speed: 'normal', skip: params.has('still') || loadSettings().skip });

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
  root.replaceChildren(
    Object.assign(document.createElement('p'), {
      className: 'loading',
      textContent: t('menu.loading'),
    }),
  );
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
      onMenu: showMainMenu,
      onAgain: () => void begin(randomSeed(), null, false, restored?.config ?? config, setup),
    });
  } catch (e) {
    console.error(e);
    showMainMenu();
    root.querySelector('.error')?.replaceChildren(t('menu.failed'));
  }
}

const TABLE_KEY = 'harborfall.table.v1';

/** The tabletop session survives a reload; storage that refuses is not an error. */
function openTable(): void {
  showTable(root, {
    rng: Math.random,
    load: () => {
      try {
        return parseTable(localStorage.getItem(TABLE_KEY) ?? '');
      } catch {
        return null;
      }
    },
    save: (table: Table | null) => {
      try {
        if (table === null) localStorage.removeItem(TABLE_KEY);
        else localStorage.setItem(TABLE_KEY, JSON.stringify(table));
      } catch {
        // private browsing: the session just does not persist
      }
    },
    exit: showMainMenu,
  });
}

function showMainMenu(): void {
  game?.destroy();
  game = null;
  const { restored, present } = loadGame();
  showMenu(root, {
    saved: restored
      ? { turn: restored.state.turnNumber, vp: victoryPoints(restored.state, 0) }
      : null,
    corrupt: present && restored === null,
    showTutorial: !tutorialSeen(),
    prefs: loadMenuPrefs(),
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
    onTable: openTable,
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
