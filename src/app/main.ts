import {
  createBotRng,
  createHeuristicBot,
  decideSync,
  nextActor,
  publicVp,
  type Bot,
  type BotRng,
} from '../bots';
import { GAME_TITLE } from '../config';
import {
  applyAction,
  createGame,
  getLegalActions,
  PLAYER_IDS,
  RESOURCES,
  redactEvent,
  viewFor,
  type Action,
  type GameState,
  type PlayerId,
} from '../engine';
import {
  BoardRenderer,
  DEFAULT_THEME,
  pickableActions,
  pickKey,
  toTargets,
  type BuildMode,
  type Pick,
} from '../render';
import { Hud, type HudModel } from '../ui';

document.title = GAME_TITLE;

const params = new URLSearchParams(location.search);
const demo = params.has('demo');
const seed = Number(params.get('seed') ?? 1) || 1;
const perfSeconds = Number(params.get('perf') ?? 0);
/** Seat the person plays; in demo mode all four seats are bots. */
const human: PlayerId | null = demo ? null : 0;
const viewer: PlayerId = human ?? 0;
const theme = DEFAULT_THEME;

const root = document.getElementById('app') as HTMLElement;
let state: GameState = createGame({ seed });
const bots: Bot[] = PLAYER_IDS.map(() => createHeuristicBot());
const rngs: BotRng[] = PLAYER_IDS.map((p) => createBotRng(seed * 31 + p));
let mode: BuildMode = null;
let pickable = new Map<string, Action>();
let devOn = params.has('dev');
let busy = false;

const hud = new Hud(root, theme, {
  roll: () => void act('roll_dice'),
  mode: (m) => {
    mode = mode === m ? null : m;
    refresh();
  },
  buyDev: () => void act('buy_dev_card'),
  endTurn: () => void act('end_turn'),
});

const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const renderer = await BoardRenderer.create(root, state, {
  theme,
  anchorFor: hud.anchorFor,
  insets: hud.insets,
  reducedMotion: motionQuery.matches || params.has('still'),
});
root.prepend(renderer.app.canvas);
motionQuery.addEventListener('change', (e) => (renderer.reducedMotion = e.matches));

/** True when the human seat must decide; discards, steals and trade answers are auto-played for now. */
function humanTurn(s: GameState): boolean {
  if (human === null || s.phase === 'game_over') return false;
  if (nextActor(s) !== human) return false;
  if (s.phase === 'discard' || s.phase === 'steal') return false;
  return s.trade === null || s.current === human;
}

function legalForHuman(): Action[] {
  return humanTurn(state) && human !== null ? getLegalActions(state, human) : [];
}

function statusLine(legal: readonly Action[]): string {
  const name = (p: PlayerId) => theme.players[p]?.name ?? `P${p}`;
  if (state.phase === 'game_over') return `${name(state.winner ?? 0)} wins!`;
  if (busy && legal.length === 0) return `${name(state.current)} is playing…`;
  if (legal.length === 0) return `${name(state.current)} is thinking…`;
  switch (state.phase) {
    case 'setup_forward':
    case 'setup_backward':
      return state.setup.pendingRoadFrom === null
        ? 'Place a settlement'
        : 'Place a road next to it';
    case 'roll':
      return 'Roll the dice';
    case 'move_robber':
      return 'Move the robber';
    case 'road_building':
      return 'Place a free road';
    default:
      return mode ? `Place a ${mode}` : 'Build, buy, or end your turn';
  }
}

function refresh(): void {
  const legal = busy ? [] : legalForHuman();
  if (state.phase === 'road_building' && legal.length > 0) mode = 'road';
  const has = (t: Action['type']) => legal.some((a) => a.type === t);
  if (mode === 'road' && !has('build_road')) mode = null;
  if (mode === 'settlement' && !has('build_settlement')) mode = null;
  if (mode === 'city' && !has('build_city')) mode = null;
  pickable = pickableActions(legal, mode);
  const targets = toTargets(pickable);
  renderer.setHighlights(targets, onPick);

  let dev: string | null = null;
  if (devOn) {
    // independent check: the overlay marks spots straight from getLegalActions
    const all = human === null ? [] : getLegalActions(state, human);
    const spot = (a: Action) =>
      a.type === 'place_setup_settlement' ||
      a.type === 'place_setup_road' ||
      a.type === 'move_robber' ||
      (a.type === 'build_road' && mode === 'road') ||
      (a.type === 'build_settlement' && mode === 'settlement') ||
      (a.type === 'build_city' && mode === 'city');
    const expected = { vertices: [] as number[], edges: [] as number[], hexes: [] as number[] };
    for (const a of humanTurn(state) && !busy ? all.filter(spot) : []) {
      if (
        a.type === 'place_setup_settlement' ||
        a.type === 'build_settlement' ||
        a.type === 'build_city'
      )
        expected.vertices.push(a.vertex);
      else if (a.type === 'place_setup_road' || a.type === 'build_road')
        expected.edges.push(a.edge);
      else if (a.type === 'move_robber') expected.hexes.push(a.hex);
    }
    const r = renderer.setDevOverlay(expected);
    dev = r
      ? `DEV OVERLAY (D)\nphase ${state.phase} · mode ${mode ?? '-'}\nlegal spots ${r.expected} · highlighted ${r.highlighted}\nmissing ${r.missing.length ? r.missing.join(' ') : 'none'}\nextra ${r.extra.length ? r.extra.join(' ') : 'none'}\n${r.missing.length + r.extra.length === 0 ? 'MATCH ✓' : 'MISMATCH ✗'}`
      : null;
    (window as unknown as { __devReport: unknown }).__devReport = r;
  } else renderer.setDevOverlay(null);

  const view = viewFor(state, viewer);
  const model: HudModel = {
    players: PLAYER_IDS.map((p) => {
      const other = view.others.find((o) => o.id === p);
      const me = p === viewer;
      return {
        name: theme.players[p]?.name ?? `P${p}`,
        vp: publicVp(view, p),
        cards: me ? RESOURCES.reduce((n, r) => n + view.me.hand[r], 0) : (other?.handCount ?? 0),
        devCards: me
          ? view.me.devCards.length + view.me.newDevCards.length
          : (other?.devCardCount ?? 0),
        knights: me ? view.me.knightsPlayed : (other?.knightsPlayed ?? 0),
        longestRoad: view.awards.longestRoad === p,
        largestArmy: view.awards.largestArmy === p,
        active: state.current === p,
        you: p === human,
      };
    }),
    status: statusLine(legal),
    hand:
      human === null
        ? []
        : RESOURCES.map((r) => ({
            label: theme.resource[r].label,
            color: theme.resource[r].color,
            count: view.me.hand[r],
          })),
    can: {
      roll: has('roll_dice'),
      road: has('build_road') && state.phase !== 'road_building',
      settlement: has('build_settlement'),
      city: has('build_city'),
      buyDev: has('buy_dev_card'),
      endTurn: has('end_turn'),
    },
    mode,
    dev,
  };
  hud.update(model);
}

async function apply(action: Action): Promise<void> {
  const r = applyAction(state, action);
  if (!r.ok) {
    console.warn('rejected', action, r.error);
    return;
  }
  state = r.state;
  busy = true;
  refresh();
  await renderer.play(
    state,
    r.events.map((e) => redactEvent(e, viewer)),
  );
  busy = false;
}

const pause = (ms: number) => new Promise<void>((res) => setTimeout(res, ms));

let running = false;
/** Lets bots act until the human must decide or the game ends. */
async function run(): Promise<void> {
  if (running) return;
  running = true;
  while (state.phase !== 'game_over' && !humanTurn(state)) {
    const actor = nextActor(state);
    const bot = bots[actor] as Bot;
    const d = decideSync(
      bot,
      viewFor(state, actor),
      getLegalActions(state, actor),
      rngs[actor] as BotRng,
    );
    await apply(d.action);
    await pause(demo ? 60 : 180);
  }
  running = false;
  refresh();
}

function onPick(p: Pick): void {
  const a = pickable.get(pickKey(p));
  if (!a || busy) return;
  void apply(a).then(() => {
    if (a.type === 'build_road' || a.type === 'build_settlement' || a.type === 'build_city') {
      if (state.phase !== 'road_building') mode = null;
    }
    refresh();
    void run();
  });
}

function act(type: 'roll_dice' | 'buy_dev_card' | 'end_turn'): void {
  const a = legalForHuman().find((x) => x.type === type);
  if (!a || busy) return;
  mode = null;
  void apply(a).then(() => {
    refresh();
    void run();
  });
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'd' || e.key === 'D') {
    devOn = !devOn;
    refresh();
  }
});
window.addEventListener('resize', () => renderer.fit());

// dev hook for scripted checks (screenshots, overlay)
(window as unknown as { __hf: unknown }).__hf = {
  spot: (p: Pick) => renderer.spotOnScreen(p),
  targets: () => toTargets(pickable),
  phase: () => state.phase,
  renderer,
};

refresh();
void run();

if (perfSeconds > 0) {
  void renderer.measure(perfSeconds * 1000).then((r) => {
    (window as unknown as { __perf: unknown }).__perf = r;
    console.info('perf', JSON.stringify(r));
  });
}
