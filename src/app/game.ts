import {
  createBotRng,
  createBot,
  createHeuristicBot,
  decideSync,
  nextActor,
  publicVp,
  type Bot,
  type BotRng,
} from '../bots';
import {
  applyAction,
  bankRatio,
  canonicalJson,
  createGame,
  getLegalActions,
  hashState,
  PLAYER_IDS,
  RESOURCES,
  redactEvent,
  viewFor,
  type Action,
  type ActionError,
  type DevCard,
  type GameEvent,
  type GameState,
  type Hand,
  type PlayerId,
  type Resource,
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
import {
  Hud,
  TradeDialog,
  describeEvent,
  discardDialog,
  errorText,
  incomingTradeDialog,
  monopolyDialog,
  playerName,
  plentyDialog,
  settingsDialog,
  stealDialog,
  t,
  tutorialDialog,
  victoryDialog,
  type HudModel,
  type Modal,
  type Settings,
  type TradeModel,
} from '../ui';
import {
  DEFAULT_CONFIG,
  clearSave,
  markTutorialSeen,
  saveGame,
  saveSettings,
  type GameConfig,
  type Restored,
} from './save';
import { buildStats } from './stats';

export interface GameOptions {
  readonly host: HTMLElement;
  readonly seed: number;
  readonly restored: Restored | null;
  readonly config?: GameConfig;
  readonly tutorial: boolean;
  readonly settings: Settings;
  /** Human seat; null plays four bots (demo and perf runs). */
  readonly human: PlayerId | null;
  readonly dev: boolean;
  onMenu(): void;
  onAgain(): void;
}

export interface GameHandle {
  destroy(): void;
}

const same = (a: Action, b: Action): boolean => canonicalJson(a) === canonicalJson(b);
const PLAY_TYPE: Partial<Record<DevCard, Action['type']>> = {
  knight: 'play_knight',
  road_building: 'play_road_building',
  year_of_plenty: 'play_year_of_plenty',
  monopoly: 'play_monopoly',
};

export async function startGame(o: GameOptions): Promise<GameHandle> {
  const { host, human } = o;
  const viewer: PlayerId = human ?? 0;
  const theme = DEFAULT_THEME;

  const seed = o.seed;
  let state: GameState = o.restored?.state ?? createGame({ seed });
  const actions: Action[] = o.restored ? [...o.restored.actions] : [];
  const history: GameEvent[][] = o.restored ? o.restored.events.map((e) => [...e]) : [];
  const log: string[] = history.flatMap((batch) =>
    batch.flatMap((e) => describeEvent(redactEvent(e, viewer)) ?? []),
  );
  const config = o.restored?.config ?? o.config ?? DEFAULT_CONFIG;
  const bots: Bot[] = PLAYER_IDS.map((p) => createBot(config.levels[p]));
  const rngs: BotRng[] = PLAYER_IDS.map((p) => createBotRng(seed * 31 + p + actions.length));

  let settings = o.settings;
  let mode: BuildMode = null;
  let pickable = new Map<string, Action>();
  let inflight = 0;
  let stopped = false;
  let running = false;
  let devOn = o.dev;
  let pending: Promise<void> = Promise.resolve();
  let victory: Modal | null = null;
  let auto: { key: string; modal: Modal } | null = null;
  let tradeDlg: TradeDialog | null = null;
  let devDlg: Modal | null = null;
  let utility: Modal | null = null;

  const hud = new Hud(host, {
    roll: () => humanDo('roll_dice'),
    mode: (m) => {
      mode = mode === m ? null : m;
      refresh();
    },
    buyDev: () => humanDo('buy_dev_card'),
    endTurn: () => humanDo('end_turn'),
    trade: () => openTrade(),
    playDev: () => undefined,
    settings: () => openSettings(),
  });
  hud.setPlayDev((k) => playDev(k));

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const renderer = await BoardRenderer.create(host, state, {
    theme,
    anchorFor: hud.anchorFor,
    insets: hud.insets,
    reducedMotion: motion.matches || settings.skip,
    label: t('board.label'),
    onFocus: (f) =>
      hud.announce(
        f ? t('spot.focus', { kind: t(`spot.${f.kind}`), i: f.index, n: f.total }) : t('spot.none'),
      ),
  });
  host.prepend(renderer.app.canvas);
  const applySettings = () => {
    renderer.reducedMotion = motion.matches || settings.skip;
    renderer.speed = settings.speed === 'fast' ? 2.2 : 1;
  };
  applySettings();
  const onMotion = () => applySettings();
  motion.addEventListener('change', onMotion);

  // ---------- derived facts ----------
  const over = () => state.phase === 'game_over';
  const humanToAct = () => human !== null && !over() && nextActor(state) === human;
  const busy = () => inflight > 0;
  const legalNow = (): Action[] =>
    humanToAct() && human !== null && !busy() ? getLegalActions(state, human) : [];
  const botPause = () => (settings.skip ? 15 : settings.speed === 'fast' ? 90 : 520);
  const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

  // ---------- applying actions ----------
  function commit(action: Action): ActionError | null {
    const r = applyAction(state, action);
    if (!r.ok) return r.error;
    // the human accepted someone else's offer: tell them how it ended, since the proposer decides
    const waiting =
      human !== null &&
      state.trade !== null &&
      state.trade.from !== human &&
      state.trade.responses[human] === 'accept';
    const proposer = state.trade?.from;
    if (waiting || (action.type === 'accept_trade' && action.player === human)) {
      const from = state.trade?.from ?? proposer;
      for (const e of r.events) {
        if (e.type === 'trade_completed' && from !== undefined)
          hud.toast(
            e.partner === human
              ? t('trade.resultDone')
              : t('trade.resultOther', { name: playerName(e.player) }),
            e.partner === human ? 'info' : 'error',
          );
        if (e.type === 'trade_cancelled' && from !== undefined)
          hud.toast(t('trade.resultCancelled', { name: playerName(from) }));
      }
    }
    const before = state;
    state = r.state;
    void before;
    actions.push(action);
    history.push([...r.events]);
    for (const e of r.events) {
      const line = describeEvent(redactEvent(e, viewer));
      if (line) log.push(line);
    }
    if (over()) clearSave();
    else saveGame(seed, actions, state, config);
    const snapshot = state;
    const shown = r.events.map((e) => redactEvent(e, viewer));
    inflight += 1;
    pending = pending
      .then(() => renderer.play(snapshot, shown))
      .catch(() => undefined)
      .then(() => {
        inflight -= 1;
        if (inflight === 0) refresh();
      });
    refresh();
    return null;
  }

  function humanDo(type: 'roll_dice' | 'buy_dev_card' | 'end_turn'): void {
    const a = legalNow().find((x) => x.type === type);
    if (!a || human === null) return;
    mode = null;
    afterHuman(commit(a));
  }

  function afterHuman(err: ActionError | null): string | null {
    if (err) {
      const msg = errorText(err.code);
      hud.toast(msg);
      return msg;
    }
    void run();
    return null;
  }

  async function run(): Promise<void> {
    if (running) return;
    running = true;
    try {
      while (!stopped && !over() && !humanToAct()) {
        await pending;
        if (stopped) break;
        await sleep(botPause());
        if (stopped || over() || humanToAct()) continue;
        const actor = nextActor(state);
        const legal = getLegalActions(state, actor);
        if (legal.length === 0) break;
        const d = decideSync(
          bots[actor] as Bot,
          viewFor(state, actor),
          legal,
          rngs[actor] as BotRng,
        );
        commit(d.action);
      }
      await pending;
    } finally {
      running = false;
      refresh();
    }
  }

  // ---------- board interaction ----------
  function onPick(p: Pick): void {
    const a = pickable.get(pickKey(p));
    if (!a || busy()) return;
    const road =
      a.type === 'build_road' || a.type === 'build_settlement' || a.type === 'build_city';
    if (road && state.phase !== 'road_building') mode = null;
    afterHuman(commit(a));
  }

  // ---------- dialogs ----------
  const closeAuto = () => {
    auto?.modal.close();
    auto = null;
  };
  const openAuto = (key: string, make: () => Modal) => {
    if (auto?.key === key) return;
    closeAuto();
    auto = { key, modal: make().show() };
  };

  function syncDialogs(legal: readonly Action[]): void {
    if (over()) {
      closeAuto();
      tradeDlg?.modal.close();
      if (!victory && !busy()) {
        victory = victoryDialog(buildStats(state, history, human), {
          again: () => {
            victory?.close();
            o.onAgain();
          },
          menu: () => {
            victory?.close();
            o.onMenu();
          },
        }).show();
      }
      return;
    }
    if (human === null || legal.length === 0) {
      if (!humanToAct() || busy()) closeAuto();
      return;
    }
    if (state.phase === 'discard') {
      const owed = state.discardsOwed[human] ?? 0;
      openAuto(`discard-${owed}-${hashState(state.players[human]?.hand)}`, () =>
        discardDialog({
          owed,
          hand: (state.players[human] as GameState['players'][number]).hand,
          isLegal: (cards) =>
            legal.some(
              (a) => a.type === 'discard' && same(a, { type: 'discard', player: human, cards }),
            ),
          onConfirm: (cards) => {
            closeAuto();
            afterHuman(commit({ type: 'discard', player: human, cards }));
          },
        }),
      );
    } else if (state.phase === 'steal') {
      const victims = legal.flatMap((a) => (a.type === 'steal' ? [a.victim] : []));
      openAuto(`steal-${victims.join('')}`, () =>
        stealDialog(
          victims.map((id) => ({
            id,
            cards: viewFor(state, human).others.find((x) => x.id === id)?.handCount ?? 0,
          })),
          (id) => {
            closeAuto();
            afterHuman(commit({ type: 'steal', player: human, victim: id }));
          },
        ),
      );
    } else if (state.phase === 'main' && state.trade !== null && state.current !== human) {
      const tr = state.trade;
      const counters = legal.flatMap((a) => (a.type === 'counter_trade' ? [a] : []));
      openAuto(`in-${hashState(tr)}`, () =>
        incomingTradeDialog(
          {
            from: tr.from,
            give: tr.give,
            want: tr.want,
            canAccept: legal.some((a) => a.type === 'accept_trade'),
            counters: counters.map((c) => ({ give: c.give, want: c.want })),
          },
          {
            accept: () => {
              closeAuto();
              afterHuman(commit({ type: 'accept_trade', player: human }));
            },
            reject: () => {
              closeAuto();
              afterHuman(commit({ type: 'reject_trade', player: human }));
            },
            counter: (i) => {
              const c = counters[i];
              if (!c) return;
              closeAuto();
              afterHuman(commit(c));
            },
          },
        ),
      );
    } else closeAuto();
  }

  function tradeModel(legal: readonly Action[]): TradeModel {
    const me = state.players[viewer] as GameState['players'][number];
    const tr = state.trade;
    const ratio = Object.fromEntries(
      RESOURCES.map((r) => [r, bankRatio(state, viewer, r)]),
    ) as Record<Resource, number>;
    return {
      hand: me.hand,
      bank: {
        options: legal.flatMap((a) =>
          a.type === 'bank_trade' ? [{ give: a.give, receive: a.receive }] : [],
        ),
        ratio,
      },
      offer:
        tr && tr.from === viewer
          ? {
              give: tr.give,
              want: tr.want,
              countered: tr.countered,
              answers: PLAYER_IDS.filter((p) => p !== viewer).map((id) => ({
                id,
                answer: tr.responses[id] ?? null,
              })),
              confirmable: legal.flatMap((a) => (a.type === 'confirm_trade' ? [a.partner] : [])),
            }
          : null,
    };
  }

  function openTrade(): void {
    if (tradeDlg?.modal.isOpen || human === null) return;
    tradeDlg = new TradeDialog(
      tradeModel(legalNow()),
      {
        bank: (give, receive) => {
          const err = commit({ type: 'bank_trade', player: human, give, receive });
          if (err) hud.toast(errorText(err.code));
          else {
            tradeDlg?.modal.close();
            void run();
          }
        },
        propose: (give: Hand, want: Hand) => {
          const err = commit({ type: 'propose_trade', player: human, give, want });
          if (err) return errorText(err.code);
          void run();
          return null;
        },
        confirm: (partner) => {
          tradeDlg?.modal.close();
          afterHuman(commit({ type: 'confirm_trade', player: human, partner }));
        },
        cancel: () => {
          tradeDlg?.modal.close();
          afterHuman(commit({ type: 'cancel_trade', player: human }));
        },
      },
      () => {
        tradeDlg = null;
      },
    );
    tradeDlg.modal.show();
  }

  function playDev(kind: DevCard): void {
    if (human === null || busy()) return;
    const legal = legalNow();
    const type = PLAY_TYPE[kind];
    if (!type || !legal.some((a) => a.type === type)) return;
    devDlg?.close();
    if (kind === 'knight' || kind === 'road_building') {
      mode = null;
      const a = legal.find((x) => x.type === type);
      if (a) afterHuman(commit(a));
    } else if (kind === 'monopoly') {
      devDlg = monopolyDialog(
        (resource) => {
          devDlg?.close();
          afterHuman(commit({ type: 'play_monopoly', player: human, resource }));
        },
        () => (devDlg = null),
      ).show();
    } else {
      devDlg = plentyDialog(
        (resources) =>
          legal.some((a) => same(a, { type: 'play_year_of_plenty', player: human, resources })) ||
          legal.some((a) =>
            same(a, {
              type: 'play_year_of_plenty',
              player: human,
              resources: [resources[1], resources[0]],
            }),
          ),
        (resources) => {
          const direct = { type: 'play_year_of_plenty', player: human, resources } as const;
          const swapped = {
            ...direct,
            resources: [resources[1], resources[0]] as [Resource, Resource],
          };
          const pick = legal.some((a) => same(a, direct)) ? direct : swapped;
          devDlg?.close();
          afterHuman(commit(pick));
        },
        () => (devDlg = null),
      ).show();
    }
  }

  function openSettings(): void {
    utility?.close();
    utility = settingsDialog(settings, {
      change: (next) => {
        settings = next;
        saveSettings(next);
        applySettings();
      },
      menu: () => o.onMenu(),
      help: () => showTutorial(),
    }).show();
  }

  function showTutorial(): void {
    utility?.close();
    utility = tutorialDialog(() => markTutorialSeen()).show();
  }

  // ---------- HUD model ----------
  function statusText(legal: readonly Action[]): string {
    if (over()) return t('status.won', { name: playerName(state.winner ?? state.current) });
    if (!humanToAct() || busy() || legal.length === 0) {
      return t('status.playing', { name: playerName(busy() ? state.current : nextActor(state)) });
    }
    switch (state.phase) {
      case 'setup_forward':
      case 'setup_backward':
        return state.setup.pendingRoadFrom === null
          ? t('status.setupSettlement')
          : t('status.setupRoad');
      case 'roll':
        return t('status.roll');
      case 'move_robber':
        return t('status.robber');
      case 'discard':
        return t('status.discard');
      case 'steal':
        return t('status.steal');
      case 'road_building':
        return t('status.roadBuilding');
      default:
        if (state.trade !== null && state.current !== human) return t('status.answer');
        return mode ? t('status.place', { what: t(`hud.${mode}`) }) : t('status.main');
    }
  }

  function refresh(): void {
    if (stopped) return;
    const legal = legalNow();
    const has = (ty: Action['type']) => legal.some((a) => a.type === ty);
    if (state.phase === 'road_building' && legal.length > 0) mode = 'road';
    if (mode === 'road' && !has('build_road')) mode = null;
    if (mode === 'settlement' && !has('build_settlement')) mode = null;
    if (mode === 'city' && !has('build_city')) mode = null;
    pickable = pickableActions(legal, mode);
    renderer.setHighlights(toTargets(pickable), onPick);

    let dev: string | null = null;
    if (devOn) {
      const exp = { vertices: [] as number[], edges: [] as number[], hexes: [] as number[] };
      for (const a of legal) {
        if (
          !pickable.has(
            a.type === 'place_setup_settlement' ||
              a.type === 'build_settlement' ||
              a.type === 'build_city'
              ? `vertex:${a.vertex}`
              : a.type === 'place_setup_road' || a.type === 'build_road'
                ? `edge:${a.edge}`
                : a.type === 'move_robber'
                  ? `hex:${a.hex}`
                  : '',
          )
        )
          continue;
        if (
          a.type === 'place_setup_settlement' ||
          a.type === 'build_settlement' ||
          a.type === 'build_city'
        )
          exp.vertices.push(a.vertex);
        else if (a.type === 'place_setup_road' || a.type === 'build_road') exp.edges.push(a.edge);
        else if (a.type === 'move_robber') exp.hexes.push(a.hex);
      }
      const r = renderer.setDevOverlay(exp);
      if (r) {
        const ok = r.missing.length + r.extra.length === 0;
        dev = t('dev.report', {
          e: r.expected,
          h: r.highlighted,
          m: r.missing.length,
          x: r.extra.length,
          r: t(ok ? 'dev.match' : 'dev.mismatch'),
        });
      }
      (window as unknown as { __devReport: unknown }).__devReport = r;
    } else renderer.setDevOverlay(null);

    const view = viewFor(state, viewer);
    const me = view.me;
    const playable = (k: DevCard) => {
      const ty = PLAY_TYPE[k];
      return ty !== undefined && has(ty);
    };
    const model: HudModel = {
      turn: state.turnNumber,
      players: PLAYER_IDS.map((p) => {
        const other = view.others.find((x) => x.id === p);
        const mine = p === viewer;
        return {
          id: p,
          vp: publicVp(view, p),
          cards: mine ? RESOURCES.reduce((n, r) => n + me.hand[r], 0) : (other?.handCount ?? 0),
          devCards: mine ? me.devCards.length + me.newDevCards.length : (other?.devCardCount ?? 0),
          knights: mine ? me.knightsPlayed : (other?.knightsPlayed ?? 0),
          piecesLeft: mine ? me.piecesLeft : (other?.piecesLeft ?? me.piecesLeft),
          longestRoad: view.awards.longestRoad === p,
          largestArmy: view.awards.largestArmy === p,
          active: state.current === p,
          you: mine,
        };
      }),
      status: statusText(legal),
      hand: me.hand,
      devCards: [
        ...me.devCards.map((kind) => ({ kind, playable: playable(kind), isNew: false })),
        ...me.newDevCards.map((kind) => ({ kind, playable: false, isNew: true })),
      ],
      dice: state.lastRoll,
      can: {
        roll: has('roll_dice'),
        road: has('build_road') && state.phase !== 'road_building',
        settlement: has('build_settlement'),
        city: has('build_city'),
        buyDev: has('buy_dev_card'),
        endTurn: has('end_turn'),
        trade: legal.some(
          (a) =>
            a.type === 'propose_trade' ||
            a.type === 'bank_trade' ||
            a.type === 'cancel_trade' ||
            a.type === 'confirm_trade',
        ),
      },
      mode,
      log,
      dev,
    };
    hud.update(model);
    tradeDlg?.update(tradeModel(legal));
    syncDialogs(legal);
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.key.toLowerCase() === 'd' && !(e.target instanceof HTMLInputElement)) {
      devOn = !devOn;
      refresh();
    }
  };
  window.addEventListener('keydown', onKey);

  if (o.tutorial) showTutorial();
  refresh();
  void run();

  // Test hooks: only with ?dev=1, never part of normal play.
  if (o.dev) {
    const heuristic = createHeuristicBot();
    const hfRng = createBotRng(seed + 99);
    (window as unknown as { __hf: unknown }).__hf = {
      renderer,
      state: () => JSON.parse(JSON.stringify(state)) as GameState,
      hash: () => hashState(state),
      phase: () => state.phase,
      over,
      busy: () => busy() || running,
      toAct: humanToAct,
      legal: () => (human === null ? [] : getLegalActions(state, human)),
      suggest: () => {
        if (human === null) return null;
        const legal = getLegalActions(state, human);
        return legal.length === 0
          ? null
          : decideSync(heuristic, viewFor(state, human), legal, hfRng).action;
      },
      spot: (p: Pick) => renderer.spotOnScreen(p),
      targets: () => toTargets(pickable),
      actions: () => actions.length,
      /** Test staging: replace the game with `next` (must be a valid GameState). */
      load: (next: GameState) => {
        state = next;
        renderer.sync(state);
        refresh();
        void run();
      },
      seed: () => seed,
    };
    void seed;
  }

  return {
    destroy() {
      stopped = true;
      window.removeEventListener('keydown', onKey);
      motion.removeEventListener('change', onMotion);
      for (const m of [victory, auto?.modal, tradeDlg?.modal, devDlg, utility]) m?.close();
      renderer.destroy();
      hud.root.remove();
    },
  };
}
