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
  BOON_HAND_LIMIT,
  canonicalJson,
  contributions,
  deckOf,
  improveCost,
  TRACKS,
  createGame,
  getLegalActions,
  hashState,
  ISLAND_BONUS_VP,
  PLAYER_IDS,
  raiderStrength,
  RESOURCES,
  shipsLeft,
  victoryTarget,
  redactEvent,
  viewFor,
  type Action,
  type Card,
  type ActionError,
  type DevCard,
  type GameEvent,
  type GameState,
  type CommodityHand,
  type Hand,
  type PlayerId,
  type Resource,
  type Track,
} from '../engine';
import {
  BoardRenderer,
  DEFAULT_THEME,
  pickableActions,
  pickKey,
  toTargets,
  type BuildMode,
  type Pick,
  type RenderState,
} from '../render';
import {
  Hud,
  TradeDialog,
  describeEvent,
  discardDialog,
  errorText,
  incomingTradeDialog,
  monopolyDialog,
  opening,
  playerName,
  plentyDialog,
  settingsDialog,
  stealDialog,
  t,
  tutorialDialog,
  victoryDialog,
  boonName,
  boonText,
  cardName,
  comName,
  expansionTutorial,
  raidOverlay,
  resName,
  trackName,
  type ChoiceModel,
  type ChoiceOption,
  type ExpHudModel,
  type HudModel,
  type Modal,
  type Settings,
  type SwapModel,
  type TradeModel,
  setMotion,
} from '../ui';
import {
  DEFAULT_CONFIG,
  clearSave,
  expansionTutorialSeen,
  markExpansionTutorialSeen,
  markTutorialSeen,
  saveGame,
  saveSettings,
  markSeaTutorialSeen,
  seaTutorialSeen,
  type GameConfig,
  type Restored,
} from './save';
import { scoreParts } from './score';
import { buildStats } from './stats';
import {
  handKey,
  intentOf,
  nextSteps,
  stepKey,
  type IntentId,
  type Step,
  keepOffer,
} from './intent';

const zeroCom = () => ({ fabric: 0, ingot: 0, scroll: 0 });

/**
 * The open multi-step choice: an intent (or the knights sub-menu) and the steps picked so far.
 * `route` asks whether a road or a ship goes on one edge that takes both.
 */
type OpenIntent =
  | { readonly id: IntentId | 'knights'; readonly chosen: readonly Step[] }
  | { readonly id: 'route'; readonly chosen: readonly Step[]; readonly edge: number };
type RouteAction = Extract<
  Action,
  { type: 'place_setup_road' | 'place_setup_ship' | 'build_road' | 'build_ship' }
>;
const pieceOf = (a: RouteAction): 'road' | 'ship' =>
  a.type === 'place_setup_ship' || a.type === 'build_ship' ? 'ship' : 'road';
const KNIGHT_INTENTS: readonly IntentId[] = [
  'knight_build',
  'knight_activate',
  'knight_promote',
  'knight_move',
  'knight_chase',
];
const PROMPT_TEXT = {
  pillage_city: 'prompt.pillage',
  academy_pick: 'prompt.academy',
  relocate_knight: 'prompt.relocate',
  draw_boon: 'prompt.drawBoon',
  discard_boon: 'prompt.discardBoon',
  give_cards: 'prompt.give',
  take_cards: 'prompt.take',
  take_boon: 'prompt.spy',
  surrender_knight: 'prompt.surrender',
  place_capital: 'prompt.capital',
  pick_gold: 'prompt.gold',
} as const;

/** Arabic label for an option step key such as `track:council` or `hand:wood1,fabric2`. */
function optionLabel(key: string): string {
  const [kind, val = ''] = key.split(':') as [string, string | undefined];
  switch (kind) {
    case 'track':
      return trackName(val as Track);
    case 'give':
      return t('choice.give', { card: cardName(val as Resource) });
    case 'get':
      return t('choice.get', { card: cardName(val as Resource) });
    case 'res':
      return resName(val as Resource);
    case 'com':
      return comName(val as 'fabric');
    case 'card':
      return boonName(val as never);
    case 'player':
      return playerName(Number(val) as PlayerId);
    case 'piece':
      return t(`piece.${val as 'robber' | 'pirate' | 'road' | 'ship'}`);
    case 'die':
      return t('choice.die', { n: val });
    case 'hand': {
      if (val === '') return t('choice.empty');
      return val
        .split(',')
        .map((p) => {
          const m = /^([a-z]+)(\d+)$/.exec(p);
          return m ? `${m[2]} ${cardName(m[1] as Resource)}` : p;
        })
        .join(t('log.sep'));
    }
    default:
      return key;
  }
}

export interface GameOptions {
  readonly host: HTMLElement;
  readonly seed: number;
  readonly restored: Restored | null;
  readonly config?: GameConfig;
  readonly mode?: 'base' | 'expansion';
  /** A map id turns the seafaring module on. */
  readonly map?: string;
  readonly tutorial: boolean;
  readonly settings: Settings;
  /** Human seat; null plays four bots (demo and perf runs). */
  readonly human: PlayerId | null;
  readonly dev: boolean;
  /** The game stands: put it in place of the loading screen. Resolves once it is there. */
  onReady(): Promise<void>;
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
  const { ms } = theme.motion;

  const seed = o.seed;
  let state: GameState =
    o.restored?.state ??
    createGame({
      seed,
      mode: o.mode ?? 'base',
      ...(o.map === undefined ? {} : { map: o.map }),
    });
  const isSea = state.sea !== undefined;
  /** What the board may show: unexplored hexes stay unknown to the renderer too. */
  const visible = (): RenderState => (isSea ? viewFor(state, viewer) : state);
  const actions: Action[] = o.restored ? [...o.restored.actions] : [];
  const history: GameEvent[][] = o.restored ? o.restored.events.map((e) => [...e]) : [];
  const log: string[] = history.flatMap((batch) =>
    batch.flatMap((e) => describeEvent(redactEvent(e, viewer), isSea) ?? []),
  );
  const config = o.restored?.config ?? o.config ?? DEFAULT_CONFIG;
  const bots: Bot[] = PLAYER_IDS.map((p) => createBot(config.levels[p as 0]));
  const rngs: BotRng[] = PLAYER_IDS.map((p) => createBotRng(seed * 31 + p + actions.length));

  let settings = o.settings;
  let mode: BuildMode = null;
  let pickable = new Map<string, readonly Action[]>();
  let inflight = 0;
  /** The roll being played: the panels still show the game as it was before it. */
  let aloft: readonly GameEvent[] | null = null;
  let shownModel: HudModel | null = null;
  let stopped = false;
  let running = false;
  let devOn = o.dev;
  let pending: Promise<void> = Promise.resolve();
  let victory: Modal | null = null;
  let auto: { key: string; modal: Modal } | null = null;
  let tradeDlg: TradeDialog | null = null;
  let devDlg: Modal | null = null;
  let utility: Modal | null = null;
  let intent: OpenIntent | null = null;
  let room = '';
  const isX = state.exp !== undefined;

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
    help: () => showGuide(),
    home: () => o.onMenu(),
    moveShip: () => startIntent('move_ship'),
    wholeMap: () => renderer.resetView(),
    confirmSpot: () => renderer.resolveArmed(true),
  });
  hud.setPlayDev((k) => playDev(k));

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  // the number discs are painted once, so their typeface has to be there first
  await document.fonts.load('400 48px Rakkas', '0123456789:').catch(() => []);
  const renderer = await BoardRenderer.create(host, visible(), {
    theme,
    anchorFor: hud.anchorFor,
    insets: hud.insets,
    reducedMotion: motion.matches || settings.skip,
    label: t(isSea ? 'board.labelSea' : 'board.label'),
    onArm: (p) => hud.setArmed(p !== null),
    onView: (moved) => hud.setMoved(moved),
    onRaid: (raid) =>
      raidOverlay(
        raid,
        settings.skip
          ? ms.raidSkip
          : motion.matches || settings.speed === 'fast'
            ? ms.raidFast
            : ms.raid,
      ),
    onMoment: (m) => {
      hud.moment(m, human);
      if (m.kind === 'landed' && aloft) told(aloft);
    },
    onFocus: (f) =>
      hud.announce(
        f ? t('spot.focus', { kind: spotName(f), i: f.index, n: f.total }) : t('spot.none'),
      ),
  });
  host.prepend(renderer.app.canvas);
  const applySettings = () => {
    renderer.reducedMotion = motion.matches || settings.skip;
    renderer.speed = settings.speed === 'fast' ? 1 / theme.motion.fast : 1;
    setMotion(settings);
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
  const botPause = () =>
    settings.skip ? ms.botSkip : settings.speed === 'fast' ? ms.botFast : ms.bot;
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
      const line = describeEvent(redactEvent(e, viewer), isSea);
      if (line) log.push(line);
    }
    if (over()) clearSave();
    else saveGame(seed, actions, state, config);
    const snapshot = visible();
    const shown = r.events.map((e) => redactEvent(e, viewer));
    inflight += 1;
    pending = pending
      .then(() => renderer.play(snapshot, shown))
      .catch(() => undefined)
      .then(() => {
        inflight -= 1;
        const rolled = aloft !== null;
        aloft = null;
        if (inflight === 0) refresh();
        if (rolled) hud.arrived();
      });
    aloft = shown.some((e) => e.type === 'dice_rolled') && !renderer.reducedMotion ? shown : null;
    if (aloft) hud.rolling();
    else refresh();
    return null;
  }

  /**
   * The dice lie still, so the panels tell what they show and nothing more. What the roll brought
   * comes when the board has played it: a raid must not be decided in a corner first.
   */
  function told(events: readonly GameEvent[]): void {
    if (stopped || !shownModel) return;
    const step = events.find((e) => e.type === 'raiders_advanced');
    const x = shownModel.x;
    shownModel = {
      ...shownModel,
      dice: state.lastRoll,
      ...(x
        ? {
            x: {
              ...x,
              omen: state.exp?.lastOmen ?? null,
              raiders: step?.position ?? x.raiders,
            },
          }
        : {}),
    };
    hud.update(shownModel);
    hud.rolling();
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
      for (;;) {
        // waits first: the game may be another one by the time the board has come to rest
        await pending;
        if (stopped || over() || humanToAct()) break;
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
        commit(keepOffer(d.action, state.current, human));
      }
    } finally {
      running = false;
      refresh();
    }
  }

  // ---------- expansion choices ----------
  const candidatesOf = (id: IntentId, legal: readonly Action[]) =>
    legal.filter((a) => intentOf(a, state.phase, isSea) === id);

  /** Road and ship actions for the edge being asked about. */
  const routesOn = (edge: number, legal: readonly Action[]): RouteAction[] =>
    legal.flatMap((a) =>
      (a.type === 'place_setup_road' ||
        a.type === 'place_setup_ship' ||
        a.type === 'build_road' ||
        a.type === 'build_ship') &&
      a.edge === edge
        ? [a]
        : [],
    );

  /** Spoken name of a board spot, from what it offers. */
  function spotName(p: Pick): string {
    const kinds = new Set((pickable.get(pickKey(p)) ?? []).map((a) => a.type));
    if (p.kind === 'edge') {
      const ship =
        intent?.id === 'move_ship' ||
        ['place_setup_ship', 'build_ship'].some((k) => kinds.has(k as Action['type']));
      const road = ['place_setup_road', 'build_road'].some((k) => kinds.has(k as Action['type']));
      return t(ship && road ? 'spot.route' : ship ? 'spot.ship' : 'spot.edge');
    }
    if (p.kind === 'hex' && state.board.hexes[p.id]?.terrain === 'sea') return t('spot.sea');
    return t(`spot.${p.kind}`);
  }

  /** Next steps for the open intent; null when it has nothing left to offer. */
  function intentSteps(legal: readonly Action[]): {
    next: readonly Step[];
    finish: Action | null;
    done: Action | null;
  } | null {
    if (!intent || intent.id === 'knights' || intent.id === 'route') return null;
    const cands = candidatesOf(intent.id, legal);
    return cands.length === 0 ? null : nextSteps(cands, intent.chosen);
  }

  function advance(): void {
    const n = intentSteps(legalNow());
    if (n?.done) {
      intent = null;
      afterHuman(commit(n.done));
      return;
    }
    if (!n && intent?.id !== 'knights') intent = null;
    refresh();
  }

  function startIntent(id: IntentId | 'knights', chosen: readonly Step[] = []): void {
    if (human === null || busy()) return;
    mode = null;
    intent = { id, chosen };
    advance();
  }

  function choose(step: Step): void {
    if (!intent) return;
    if (intent.id === 'knights') {
      if (step.kind === 'opt' && step.key.startsWith('intent:'))
        startIntent(step.key.slice(7) as IntentId);
      return;
    }
    if (intent.id === 'route') {
      const a = routesOn(intent.edge, legalNow()).find(
        (x) => step.kind === 'opt' && step.key === `piece:${pieceOf(x)}`,
      );
      intent = null;
      if (a) afterHuman(commit(a));
      else refresh();
      return;
    }
    intent = { id: intent.id, chosen: [...intent.chosen, step] };
    advance();
  }

  function choiceModel(legal: readonly Action[]): ChoiceModel | null {
    if (!intent || busy()) return null;
    if (intent.id === 'knights') {
      const options: ChoiceOption[] = KNIGHT_INTENTS.filter(
        (k) => candidatesOf(k, legal).length > 0,
      ).map((k) => ({
        key: `intent:${k}`,
        label: t(
          (k === 'knight_chase' && isSea
            ? 'intent.knight_chaseSea'
            : `intent.${k}`) as 'intent.improve',
        ),
      }));
      return {
        title: t('intent.knights'),
        help: t('intent.knightsHelp'),
        options,
        board: false,
        finish: false,
        cancel: true,
      };
    }
    if (intent.id === 'route')
      return {
        title: t('intent.route'),
        help: t('intent.routeHelp'),
        options: routesOn(intent.edge, legal).map((a) => ({
          key: `piece:${pieceOf(a)}`,
          label: t(`piece.${pieceOf(a)}`),
        })),
        board: false,
        finish: false,
        cancel: true,
      };
    const n = intentSteps(legal);
    if (!n) return null;
    const id = intent.id;
    const first = candidatesOf(id, legal)[0];
    const boon = id.startsWith('boon:') ? (id.slice(5) as Parameters<typeof boonName>[0]) : null;
    const title = boon
      ? boonName(boon)
      : id === 'prompt'
        ? t('intent.prompt')
        : t(
            (id === 'knight_chase' && isSea
              ? 'intent.knight_chaseSea'
              : `intent.${id}`) as 'intent.improve',
          );
    const picked = intent.chosen[0];
    const owed = state.sea?.gold.filter((p) => p === human).length ?? 0;
    const help = boon
      ? boonText(boon)
      : id === 'move_ship'
        ? t(picked ? 'intent.move_ship.to' : 'intent.move_ship.from')
        : id === 'blockade'
          ? t(
              picked?.kind === 'opt'
                ? picked.key === 'piece:pirate'
                  ? 'intent.blockade.pirate'
                  : 'intent.blockade.robber'
                : 'intent.blockade.piece',
            )
          : first?.type === 'pick_gold' && owed > 1
            ? t('prompt.goldMore', { n: owed })
            : id === 'prompt' && first && first.type in PROMPT_TEXT
              ? t(PROMPT_TEXT[first.type as keyof typeof PROMPT_TEXT])
              : '';
    const opts = n.next.flatMap((s) =>
      s.kind === 'opt' ? [{ key: s.key, label: optionLabel(s.key) }] : [],
    );
    return {
      title,
      help,
      options: opts.map((o) =>
        o.key.startsWith('die:') ? { ...o, aria: t('choice.dieAria', { n: o.key.slice(4) }) } : o,
      ),
      board: n.next.some((s) => s.kind !== 'opt'),
      finish: n.finish !== null,
      cancel: id === 'blockade' ? picked !== undefined : id !== 'prompt',
      back: id === 'blockade',
    };
  }

  function finishIntent(): void {
    const n = intentSteps(legalNow());
    if (!n?.finish) return;
    intent = null;
    afterHuman(commit(n.finish));
  }

  hud.setExpHandlers({
    improve: (track) => startIntent('improve', [{ kind: 'opt', key: `track:${track}` }]),
    knights: () => startIntent('knights'),
    rampart: () => startIntent('rampart'),
    discardBoon: () => startIntent('discard_boon'),
    boon: (id) => startIntent(`boon:${id}`),
    choose: (key) => choose({ kind: 'opt', key }),
    done: () => finishIntent(),
    cancel: () => {
      intent = null;
      refresh();
    },
  });

  // ---------- board interaction ----------
  function onPick(p: Pick): void {
    if (intent) {
      if (!busy()) choose({ kind: p.kind, id: p.id });
      return;
    }
    const options = pickable.get(pickKey(p)) ?? [];
    const a = options[0];
    if (!a || busy()) return;
    // the edge takes a road or a ship: ask before placing either
    if (options.length > 1) {
      intent = { id: 'route', chosen: [], edge: p.id };
      refresh();
      return;
    }
    if (state.phase !== 'road_building') mode = null;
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

  const discardOf = (cards: Hand, commodities: ExpHudModel['commodities']): Action =>
    human === null
      ? { type: 'end_turn', player: 0 }
      : isX
        ? { type: 'discard', player: human, cards, commodities }
        : { type: 'discard', player: human, cards };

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
          ...(isX ? { commodities: viewFor(state, human).myCommodities } : {}),
          isLegal: (cards, commodities) =>
            legal.some((a) => a.type === 'discard' && same(a, discardOf(cards, commodities))),
          onConfirm: (cards, commodities) => {
            closeAuto();
            afterHuman(commit(discardOf(cards, commodities)));
          },
        }),
      );
    } else if (legal.some((a) => a.type === 'give_cards' || a.type === 'take_cards')) {
      const picks = legal.flatMap((a) =>
        a.type === 'give_cards' || a.type === 'take_cards' ? [a] : [],
      );
      const first = picks[0] as (typeof picks)[number];
      const view = viewFor(state, human);
      // taking (Grand Broker) chooses from the target's cards, which the view lets this player see
      const from =
        first.type === 'take_cards' && view.peek && 'hand' in view.peek
          ? { hand: view.peek.hand, commodities: view.peek.commodities }
          : { hand: view.me.hand, commodities: view.myCommodities ?? zeroCom() };
      const n =
        RESOURCES.reduce((s, r) => s + first.cards[r], 0) +
        Object.values(first.commodities).reduce((s, c) => s + c, 0);
      const key = (h: Hand, c: ExpHudModel['commodities']) => handKey(h, c);
      const ok = new Set(picks.map((a) => key(a.cards, a.commodities)));
      openAuto(`cards-${first.type}-${hashState(from)}`, () =>
        discardDialog({
          owed: n,
          hand: from.hand,
          commodities: from.commodities,
          title: t(first.type === 'give_cards' ? 'prompt.giveTitle' : 'prompt.takeTitle', { n }),
          help: t(first.type === 'give_cards' ? 'prompt.give' : 'prompt.take'),
          confirm: t('prompt.confirm'),
          isLegal: (cards, com) => ok.has(key(cards, com)),
          onConfirm: (cards, com) => {
            const a = picks.find((x) => key(x.cards, x.commodities) === key(cards, com));
            if (!a) return;
            closeAuto();
            afterHuman(commit(a));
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
          state.sea?.robbed === 'pirate',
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
            giveCom: tr.giveCom,
            wantCom: tr.wantCom,
            canAccept: legal.some((a) => a.type === 'accept_trade'),
            counters: counters.map((c) => ({ give: c.give, want: c.want })),
            ...(tr.countered
              ? {}
              : {
                  own: {
                    hand: (state.players[human] as GameState['players'][number]).hand,
                    commodities: state.exp?.commodities[human],
                  },
                }),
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
            custom: (give, want, giveCom, wantCom) => {
              const some = (h: CommodityHand) => Object.values(h).some((n) => n > 0);
              const err = commit({
                type: 'counter_trade',
                player: human,
                give,
                want,
                ...(some(giveCom) ? { giveCom } : {}),
                ...(some(wantCom) ? { wantCom } : {}),
              });
              if (err) return errorText(err.code);
              closeAuto();
              void run();
              return null;
            },
          },
        ),
      );
    } else closeAuto();
  }

  /** Swaps that involve a commodity. The price of each kind comes from the engine's own answer. */
  function exchangeModel(legal: readonly Action[]): SwapModel {
    const swaps = legal.flatMap((a) => (a.type === 'exchange' ? [a] : []));
    const ratio: Partial<Record<Card, number>> = {};
    for (const a of swaps) {
      if (ratio[a.give] !== undefined) continue;
      const r = applyAction(state, a);
      const done = r.ok ? r.events.find((e) => e.type === 'exchanged') : undefined;
      if (done?.type === 'exchanged') ratio[a.give] = done.ratio;
    }
    return { options: swaps.map((a) => ({ give: a.give, receive: a.receive })), ratio };
  }

  function tradeModel(legal: readonly Action[]): TradeModel {
    const me = state.players[viewer] as GameState['players'][number];
    const tr = state.trade;
    const ratio = Object.fromEntries(
      RESOURCES.map((r) => [r, bankRatio(state, viewer, r)]),
    ) as Record<Resource, number>;
    return {
      hand: me.hand,
      ...(state.exp === undefined ? {} : { commodities: state.exp.commodities[viewer] }),
      bank: {
        options: legal.flatMap((a) =>
          a.type === 'bank_trade' ? [{ give: a.give, receive: a.receive }] : [],
        ),
        ratio,
      },
      ...(isX ? { exchange: exchangeModel(legal) } : {}),
      offer:
        tr && tr.from === viewer
          ? {
              give: tr.give,
              want: tr.want,
              giveCom: tr.giveCom,
              wantCom: tr.wantCom,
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
        exchange: (give, receive) => {
          tradeDlg?.modal.close();
          afterHuman(commit({ type: 'exchange', player: human, give, receive }));
        },
        propose: (give: Hand, want: Hand, giveCom: CommodityHand, wantCom: CommodityHand) => {
          // empty commodity parts stay out of the action, so base games are unchanged
          const some = (h: CommodityHand) => Object.values(h).some((n) => n > 0);
          const err = commit({
            type: 'propose_trade',
            player: human,
            give,
            want,
            ...(some(giveCom) ? { giveCom } : {}),
            ...(some(wantCom) ? { wantCom } : {}),
          });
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
      help: () => showGuide(),
    }).show();
  }

  /** The lesson of this kind of game, as the menu shows it. */
  function showGuide(): void {
    if (!isX) return showTutorial();
    utility?.close();
    utility = expansionTutorial({ target: victoryTarget(state), sea: isSea }, () => undefined);
  }

  function showTutorial(): void {
    utility?.close();
    utility = tutorialDialog(
      { target: victoryTarget(state), ...(isSea ? { sea: 'with' } : {}) },
      () => {
        markTutorialSeen();
        if (isSea) markSeaTutorialSeen();
      },
    ).show();
  }

  // ---------- HUD model ----------
  function statusText(legal: readonly Action[]): string {
    if (over()) return t('status.won', { name: playerName(state.winner ?? state.current) });
    if (!humanToAct() || busy() || legal.length === 0) {
      return t('status.playing', { name: playerName(busy() ? state.current : nextActor(state)) });
    }
    if (intent) return t('status.choice');
    switch (state.phase) {
      case 'setup_forward':
      case 'setup_backward':
        return state.setup.pendingRoadFrom === null
          ? t('status.setupSettlement')
          : t(
              legal.some((a) => a.type === 'place_setup_ship')
                ? 'status.setupRoute'
                : 'status.setupRoad',
            );
      case 'roll':
        return t('status.roll');
      case 'move_robber':
        return t('status.robber');
      case 'discard':
        return t('status.discard');
      case 'steal':
        return t('status.steal');
      case 'road_building':
        return t(
          legal.some((a) => a.type === 'build_ship')
            ? 'status.routeBuilding'
            : 'status.roadBuilding',
        );
      default:
        if (state.trade !== null && state.current !== human) return t('status.answer');
        return mode && mode !== 'route'
          ? t('status.place', { what: t(`hud.${mode}`) })
          : t('status.main');
    }
  }

  function refresh(): void {
    if (stopped || aloft) return;
    const legal = legalNow();
    const has = (ty: Action['type']) => legal.some((a) => a.type === ty);
    if (state.phase === 'road_building' && legal.length > 0) mode = 'route';
    else if (mode === 'route') mode = null;
    if (mode === 'ship' && !has('build_ship')) mode = null;
    if (mode === 'road' && !has('build_road')) mode = null;
    if (mode === 'settlement' && !has('build_settlement')) mode = null;
    if (mode === 'city' && !has('build_city')) mode = null;
    // a prompt the engine is waiting on opens by itself; choosing cards has its own dialog
    const cardPick = legal.some((a) => a.type === 'give_cards' || a.type === 'take_cards');
    if (cardPick && intent?.id === 'prompt') intent = null;
    if (
      (isX || isSea) &&
      !cardPick &&
      legal.length > 0 &&
      candidatesOf('prompt', legal).length > 0 &&
      intent?.id !== 'prompt'
    )
      intent = { id: 'prompt', chosen: [] };
    // robber or pirate? asked by itself, like a prompt
    if (candidatesOf('blockade', legal).length > 0 && intent?.id !== 'blockade')
      intent = { id: 'blockade', chosen: [] };
    if (intent?.id === 'route') {
      if (legal.length > 0 && routesOn(intent.edge, legal).length === 0) intent = null;
    } else if (intent && intent.id !== 'knights' && legal.length > 0 && !intentSteps(legal))
      intent = null;
    if (intent && !humanToAct()) intent = null;
    const steps = intentSteps(legal);
    if (intent) {
      if (intent.id !== 'route') mode = null;
      pickable = new Map(
        intent.id === 'route'
          ? [[`edge:${intent.edge}`, routesOn(intent.edge, legal)]]
          : (steps?.next ?? []).flatMap((s) => (s.kind === 'opt' ? [] : [[stepKey(s), []]])),
      );
    } else pickable = pickableActions(legal, mode);
    renderer.setHighlights(toTargets(pickable), intent?.id === 'route' ? null : onPick);

    let dev: string | null = null;
    if (devOn) {
      const r = renderer.setDevOverlay(toTargets(pickable));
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
          ...(view.sea ? { islands: ISLAND_BONUS_VP * (view.sea.bonus[p]?.length ?? 0) } : {}),
          active: state.current === p,
          you: mine,
          ...(view.exp
            ? {
                x: {
                  strength: contributions(state)[p] ?? 0,
                  levels: TRACKS.map((k) => view.exp?.improvements[p]?.[k] ?? 0) as [
                    number,
                    number,
                    number,
                  ],
                  boons: view.exp.boonCounts[p] ?? 0,
                },
                cards: mine
                  ? RESOURCES.reduce((n, r) => n + me.hand[r], 0) +
                    Object.values(view.myCommodities ?? {}).reduce((n, c) => n + c, 0)
                  : (other?.handCount ?? 0),
              }
            : {}),
        };
      }),
      status: statusText(legal),
      open: state.phase === 'main' && legal.length > 0 && state.current === viewer,
      target: victoryTarget(state),
      score: scoreParts(state, viewer),
      deck: view.devDeckCount,
      hand: me.hand,
      devCards: [
        ...me.devCards.map((kind) => ({ kind, playable: playable(kind), isNew: false })),
        ...me.newDevCards.map((kind) => ({ kind, playable: false, isNew: true })),
      ],
      dice: state.lastRoll,
      can: {
        roll: has('roll_dice'),
        road: has('build_road') && state.phase !== 'road_building',
        ship: has('build_ship') && state.phase !== 'road_building',
        moveShip: has('move_ship'),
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
      // a copy: the panels may keep this model while the log already goes on
      log: [...log],
      dev,
      ...(view.exp ? { x: expModel(view, legal) } : {}),
      ...(isSea
        ? {
            sea: { shipsLeft: shipsLeft(state, viewer) },
          }
        : {}),
      ...(view.exp || isSea ? { choice: choiceModel(legal) } : {}),
    };
    shownModel = model;
    hud.update(model);
    refit();
    tradeDlg?.update(tradeModel(legal));
    syncDialogs(legal);
  }

  /** The free sea depends on the parts this game has: fit the board to it when it changes. */
  function refit(): void {
    const now = JSON.stringify(hud.insets());
    if (now === room) return;
    room = now;
    renderer.fit();
  }

  function expModel(view: ReturnType<typeof viewFor>, legal: readonly Action[]): ExpHudModel {
    const x = view.exp as NonNullable<typeof view.exp>;
    const has = (id: IntentId) => candidatesOf(id, legal).length > 0;
    return {
      raiders: x.raiders,
      omen: x.lastOmen,
      strength: raiderStrength(state),
      defense: contributions(state).reduce((n, c) => n + c, 0),
      boonLimit: BOON_HAND_LIMIT,
      tracks: TRACKS.map((track) => {
        const v = x.metropolis[track];
        return {
          track,
          level: x.improvements[viewer]?.[track] ?? 0,
          owner: v === null ? null : (view.vertices[v]?.owner ?? null),
          cost: improveCost(state, viewer, track),
          can: legal.some((a) => a.type === 'improve' && a.track === track),
        };
      }),
      commodities: view.myCommodities ?? { fabric: 0, ingot: 0, scroll: 0 },
      boons: (view.myBoons ?? []).map((id) => ({
        id,
        deck: deckOf(id),
        playable: legal.some((a) => a.type === 'play_boon' && a.card === id),
      })),
      vpCards: x.boonVp[viewer]?.length ?? 0,
      can: {
        knights: KNIGHT_INTENTS.some(has),
        rampart: has('rampart'),
        exchange: has('exchange'),
        discardBoon: has('discard_boon'),
      },
    };
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.key.toLowerCase() === 'd' && !(e.target instanceof HTMLInputElement)) {
      devOn = !devOn;
      refresh();
    }
  };
  window.addEventListener('keydown', onKey);

  /** The lesson that belongs to a first game of this kind. */
  function firstLesson(): void {
    if (stopped) return;
    if (o.tutorial && isX && human !== null && !expansionTutorialSeen())
      utility = expansionTutorial({ target: victoryTarget(state), sea: isSea }, () => {
        markExpansionTutorialSeen();
        if (isSea) markSeaTutorialSeen();
      });
    else if (o.tutorial && isX && isSea && human !== null && !seaTutorialSeen())
      utility = tutorialDialog({ target: victoryTarget(state), sea: 'only' }, () =>
        markSeaTutorialSeen(),
      ).show();
    else if (o.tutorial && !isX) showTutorial();
  }

  // the game is busy until its island lies there: the first turn, the bots and the lesson wait
  inflight += 1;
  refresh();
  pending = o.onReady().then(async () => {
    if (o.restored === null && !stopped) {
      const laid = renderer.open();
      await new Promise<void>((done) => opening(hud.root, done));
      renderer.finish();
      await laid;
    }
    inflight -= 1;
    firstLesson();
    refresh();
  });
  void run();

  // Test hooks: only with ?dev=1, never part of normal play.
  if (o.dev) {
    // the expansion needs a bot that plays its actions; Normal is the heuristic plus expansion play
    const heuristic = isX || isSea ? createBot('normal') : createHeuristicBot();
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
      /** Test hook: highlights every spot of a kind and records which ids get clicked. */
      probe: (kind: Pick['kind'], count: number) => {
        const ids = Array.from({ length: count }, (_, i) => i);
        const picked: number[] = [];
        renderer.setHighlights(
          {
            vertices: kind === 'vertex' ? ids : [],
            edges: kind === 'edge' ? ids : [],
            hexes: kind === 'hex' ? ids : [],
          },
          (p) => picked.push(p.kind === kind ? p.id : -1),
        );
        (window as unknown as { __picked: number[] }).__picked = picked;
      },
      targets: () => toTargets(pickable),
      intent: () => (intent ? { id: intent.id, chosen: intent.chosen.length } : null),
      actions: () => actions.length,
      /** Test staging: replace the game with `next` (must be a valid GameState). */
      load: (next: GameState) => {
        state = next;
        renderer.sync(visible());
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
      hud.destroy();
    },
  };
}
