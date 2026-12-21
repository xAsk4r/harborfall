import '@fontsource/tajawal/arabic-400.css';
import '@fontsource/tajawal/arabic-500.css';
import '@fontsource/tajawal/arabic-700.css';
import '@fontsource/tajawal/latin-400.css';
import '@fontsource/tajawal/latin-700.css';
import '../ui/base.css';

import { victoryPoints } from '../engine';
import { showMenu, t } from '../ui';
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

const randomSeed = (): number => Math.floor(Math.random() * 1_000_000_000);

type GameMode = 'base' | 'expansion';

async function begin(
  seed: number,
  restored: Restored | null,
  tutorial: boolean,
  config?: GameConfig,
  mode: GameMode = 'base',
): Promise<void> {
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
      mode: restored?.state.mode ?? mode,
      ...(config ? { config } : {}),
      tutorial,
      settings: params.has('still') ? { ...settings, skip: true } : settings,
      human: params.has('demo') ? null : 0,
      dev,
      onMenu: showMainMenu,
      onAgain: () =>
        void begin(
          randomSeed(),
          null,
          false,
          restored?.config ?? config,
          restored?.state.mode ?? mode,
        ),
    });
  } catch {
    showMainMenu();
    root.querySelector('.error')?.replaceChildren(t('menu.failed'));
  }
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
        prefs.mode,
      );
    },
    onContinue: () => restored && void begin(restored.seed, restored, false),
  });
}

// ?demo plays four bots; ?mode=expansion picks the mode
const demoMode: GameMode = params.get('mode') === 'expansion' ? 'expansion' : 'base';
if (params.has('demo'))
  void begin(Number(params.get('seed') ?? 1) || 1, null, false, undefined, demoMode);
else showMainMenu();
