/**
 * A table around one screen: takes what people press to the engine's session, saves every step, and
 * plays it on the same board as the bot game. The cards are real, so no hand is ever shown here.
 */
import {
  BUILD_COSTS,
  TRACKS,
  applyAction,
  canUndo,
  capitalsDue,
  choiceActor,
  contributions,
  getLegalActions,
  improveCost,
  raiderStrength,
  seatsOf,
  specialBuildSeats,
  stepTable,
  undoTable,
  victoryTarget,
  type Action,
  type CardPick,
  type Fix,
  type GameEvent,
  type PlayerId,
  type TableSession,
  type Track,
} from '../engine';
import {
  BoardRenderer,
  DEFAULT_THEME,
  pickKey,
  pickableActions,
  sound,
  toTargets,
  type BuildMode,
  type Pick,
} from '../render';
import {
  cardName,
  describeEvent,
  errorText,
  opening,
  setMotion,
  t,
  trackName,
  type ChoiceModel,
  type Settings,
} from '../ui';
import { confirmDialog, settingsDialog } from '../ui/dialogs';
import { button, h } from '../ui/dom';
import type { Modal } from '../ui/modal';
import { options, toggle } from '../ui/parts';
import { raidOverlay } from '../ui/raid';
import { closingDialog } from '../ui/table/closing';
import { TableHud } from '../ui/table/hud';
import {
  EXTRAS,
  type FixCount,
  type FixView,
  type TableLook,
  type TableModel,
  type TableTileId,
  type TileView,
} from '../ui/table/view';
import { tableGuide } from '../ui/table/words';
import { KNIGHT_INTENTS, choiceOf, pieceOf, routesOn, stepsFor, type OpenIntent } from './choice';
import { intentOf, stepKey, type IntentId, type Step } from './intent';
import {
  loadTableLook,
  loadTableNotes,
  saveTableLook,
  saveTableNotes,
  saveTableSession,
} from './save';
import { countRolls } from './stats';
import { stayAwake } from './awake';
import { cardStep, cardsOf, pickOf, type CardPlay } from './tableCards';
import { fixSpots, fixTools, type FixState } from './tableFix';
import {
  handsLeft,
  justHappened,
  lastThrow,
  lived,
  paymentOf,
  resultsOf,
  seatView,
} from './tableModel';

export interface TableOptions {
  readonly host: HTMLElement;
  readonly session: TableSession;
  /** A new table: the island is laid first. */
  readonly fresh: boolean;
  readonly settings: Settings;
  readonly dev: boolean;
  /** The table stands: put it in place of the loading screen. Resolves once it is there. */
  onReady(): Promise<void>;
  changeSettings(next: Settings): void;
  /** Back to the menu; the table stays saved. */
  onMenu(): void;
  /** To the menu, ready to start another table. */
  onRestart(): void;
}

export interface TableHandle {
  destroy(): void;
}

const MODES: Readonly<Partial<Record<TableTileId, BuildMode>>> = {
  road: 'road',
  ship: 'ship',
  settlement: 'settlement',
  city: 'city',
};
const BUILDS: Readonly<Partial<Record<TableTileId, Action['type']>>> = {
  road: 'build_road',
  ship: 'build_ship',
  settlement: 'build_settlement',
  city: 'build_city',
};

export async function openTable(o: TableOptions): Promise<TableHandle> {
  const theme = DEFAULT_THEME;
  const { ms } = theme.motion;
  let table = o.session;
  let settings = o.settings;
  let look: TableLook = loadTableLook();
  const seats = seatsOf(table.state);
  const isX = table.state.exp !== undefined;
  const isSea = table.state.sea !== undefined;

  let mode: BuildMode = null;
  let intent: OpenIntent | null = null;
  /** A real card somebody laid, while the map still asks what it does. */
  let play: CardPlay | null = null;
  /** Who builds between two turns; null means the player on turn. */
  let builder: PlayerId | null = null;
  let fix: FixState | null = null;
  let pickable = new Map<string, readonly Action[]>();
  let fixes = new Map<string, Fix>();
  let inflight = 0;
  /** The dice are on their way: the screen keeps telling the game as it was. */
  let aloft = false;
  /** The window about the last step has been shown. */
  let said = false;
  let pending: Promise<void> = Promise.resolve();
  let stopped = false;
  let room = '';
  /** Closed with "end the game", without a winner; nothing in the table changes. */
  let ended = false;
  let closing: Modal | null = null;
  const dialogs = new Set<Modal>();
  const open = (m: Modal): Modal => {
    dialogs.add(m);
    return m.show();
  };

  const name = (p: PlayerId): string => table.names[p] ?? '';
  const busy = (): boolean => inflight > 0;
  const actor = (): PlayerId => {
    const s = table.state;
    if (s.phase === 'exp_choice') return choiceActor(s) ?? s.current;
    return s.phase === 'roll' && builder !== null ? builder : s.current;
  };
  const legalNow = (): Action[] =>
    busy() || fix !== null ? [] : getLegalActions(table.state, actor());

  // ---------- the screen ----------
  const hud: TableHud = new TableHud(o.host, seats, { expansion: isX, sea: isSea }, look, {
    tile: (id) => pressTile(id),
    main: () => pressMain(),
    seat: (p) => {
      if (!fix) return false;
      fix = { ...fix, seat: p };
      refresh();
      return true;
    },
    builder: (p) => {
      builder = p === table.state.current ? null : p;
      mode = null;
      intent = null;
      play = null;
      refresh();
    },
    improve: (track) => startIntent('improve', [{ kind: 'opt', key: `track:${track}` }]),
    choose: (key) => (play ? pickForCard(pickOf(key)) : choose({ kind: 'opt', key })),
    done: () => {
      const laid = play && cardStep(table.state, play, name)?.finish;
      if (laid) return void commit(laid);
      const n = intent ? stepsFor(intent, legalNow(), table.state.phase, isSea) : null;
      if (!n?.finish) return;
      intent = null;
      commit(n.finish);
    },
    cancel: () => {
      if (mode === null && intent === null && play === null) return;
      mode = null;
      intent = null;
      play = null;
      refresh();
    },
    confirmSpot: () => renderer.resolveArmed(true),
    wholeMap: () => renderer.resetView(),
    rename: (p, to) => {
      table = { ...table, names: table.names.map((x, i) => (i === p ? to : x)) };
      save();
      refresh();
    },
    points: (p, by) => void commit({ type: 'add_points', player: p, amount: by }),
    win: () => askWin(),
    results: () => showResults(),
    told: () => void renderer.sendDiceHome(),
    notes: { read: loadTableNotes, write: (text) => void saveTableNotes(text) },
    cards: () => cardsOf(table.state),
    play: (card, player) => {
      hud.closeCards();
      if (busy()) return;
      mode = null;
      intent = null;
      builder = null;
      play = { card, player, picks: [] };
      stepCard();
    },
    fix: (patch) => {
      if (fix) fix = { ...fix, ...patch };
      refresh();
    },
    count: (id, n) => correct(countFix(id, n)),
    award: (award, on) => correct({ what: 'award', award, on }),
    endFix: () => {
      fix = null;
      refresh();
    },
    home: () => o.onMenu(),
    help: () => void open(tableGuide(isX ? 'expansion' : 'base')),
    settings: () => openSettings(),
    room: () => refit(),
  });

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  // the number discs are painted once, so their typeface has to be there first
  await document.fonts.load('400 48px Rakkas', '0123456789:').catch(() => []);
  const renderer = await BoardRenderer.create(o.host, table.state, {
    theme,
    seats: seats.length,
    round: true,
    turned: () => hud.across(table.state.current),
    carryDice: hud.carryDice,
    diceSpot: () => hud.diceSpot(renderer.diceRoom()),
    anchorFor: hud.anchorFor,
    insets: hud.insets,
    reducedMotion: motion.matches || settings.skip,
    label: t(isSea ? 'board.labelSea' : 'board.label'),
    onArm: (p) => hud.setArmed(p !== null),
    onView: (moved) => hud.setMoved(moved),
    onRaid: (raid) => {
      const { choice } = table.state.exp ?? {};
      return raidOverlay(
        raid,
        settings.skip
          ? ms.raidSkip
          : motion.matches || settings.speed === 'fast'
            ? ms.raidFast
            : ms.raid,
        {
          name,
          flip: hud.across(table.state.current),
          choosing: choice?.kind === 'pillage' ? choice.queue : [],
        },
      );
    },
    onMoment: (m) => {
      if (m.kind === 'landed') {
        // the dice lie still: now the corner may tell what they show
        aloft = false;
        refresh();
      }
      // a raid is seen before anyone hears what it means
      if (m.kind === 'read' && !raided()) tell();
      hud.moment(m);
    },
    onFocus: (f) =>
      hud.announce(
        f ? t('spot.focus', { kind: t(`spot.${f.kind}`), i: f.index, n: f.total }) : t('spot.none'),
      ),
  });
  o.host.prepend(renderer.app.canvas);
  const applySettings = () => {
    renderer.reducedMotion = motion.matches || settings.skip;
    setMotion(settings);
  };
  applySettings();
  motion.addEventListener('change', applySettings);

  // ---------- steps ----------
  let warned = false;
  function save(): void {
    if (saveTableSession(table) || warned) return;
    // said once: the table goes on, it only cannot be opened again
    warned = true;
    hud.toast(t('table.notSaved'));
  }

  /** Runs after whatever the board still plays. */
  function queue(run: () => Promise<void> | void): void {
    inflight += 1;
    pending = pending
      .then(run)
      .catch((e: unknown) => console.error(e))
      .then(() => {
        inflight -= 1;
        aloft = false;
        if (renderer.diceLie) {
          // with nothing to hand out, nobody has to press anything first
          if (!hud.telling) void renderer.sendDiceHome();
        } else hud.diceHome();
        if (inflight === 0) refresh();
      });
  }

  function commit(action: Action): boolean {
    const r = stepTable(table, action);
    if (!r.ok) {
      hud.toast(errorText(r.error.code));
      return false;
    }
    const before = table.state;
    table = r.session;
    save();
    mode = null;
    said = false;
    play = null;
    hud.closeCards();
    // whoever plays on has read the window
    hud.closeResults();
    if (table.state.phase !== 'roll') builder = null;
    const { state } = table;
    aloft = !renderer.reducedMotion && r.events.some((e) => e.type === 'dice_rolled');
    queue(async () => {
      await renderer.play(state, r.events);
      after(before, r.events);
    });
    if (aloft) hud.rolling();
    else refresh();
    return true;
  }

  /** What the step leaves for the people to do, once it has been seen. */
  function after(before: TableSession['state'], events: readonly GameEvent[]): void {
    if (stopped) return;
    const done = lived(table.log);
    const last = done.at(-1);
    const setupOver = before.phase.startsWith('setup') && !table.state.phase.startsWith('setup');
    const told =
      last !== undefined &&
      (setupOver ||
        last.action.type === 'pillage_city' ||
        events.some((e) => e.type === 'dice_rolled'));
    if (told) tell();
    for (const e of events)
      if (e.type === 'capital_due')
        hud.toast(t('table.capitalDue', { track: trackName(e.track) }), 'info');
    if (events.some((e) => e.type === 'win_ready')) askWin();
  }

  function undo(): void {
    if (busy()) return;
    const back = undoTable(table);
    if (!back) return;
    sound.play('undo');
    table = back;
    save();
    mode = null;
    intent = null;
    play = null;
    hud.closeResults();
    hud.closeCards();
    const { state } = table;
    queue(() => renderer.sync(state));
    refresh();
  }

  /** The raiders came with the last throw: their scene goes before the window. */
  const raided = (): boolean =>
    lived(table.log)
      .at(-1)
      ?.events.some((e) => e.type === 'raiders_attack') ?? false;

  /** The window opens by itself once for a step, as soon as there is something to say. */
  function tell(): void {
    if (said || look.hidden.includes('results')) return;
    if (resultsOf(table.state, lived(table.log)) === null) return;
    said = true;
    showResults();
  }

  function showResults(): void {
    if (aloft) return;
    const r = resultsOf(table.state, lived(table.log));
    if (!r) return;
    const quiet =
      r.raid === null &&
      r.limits === null &&
      r.gains.length + r.blocked.length + (r.gate?.players.length ?? 0) === 0;
    // a window that only says "nothing" would cost everybody a tap
    if (quiet) hud.toast(t('table.nobody'), 'info');
    else hud.showResults(r, renderer.diceLie ? renderer.diceRoom() : null);
  }

  // ---------- pressing ----------
  function pressMain(): void {
    hud.closeResults();
    const legal = getLegalActions(table.state, table.state.current);
    const next = legal.find((a) => a.type === 'roll_dice' || a.type === 'end_turn');
    if (!next || busy()) return;
    builder = null;
    intent = null;
    play = null;
    commit(next);
  }

  function pressTile(id: TableTileId): void {
    if (id === 'undo') return undo();
    if (id === 'develop') return hud.toggleGrowth();
    if (busy()) return;
    if (id === 'card') {
      const open = play !== null;
      play = null;
      mode = null;
      intent = null;
      refresh();
      // pressed again while the map asks: somebody thought better of it
      return open ? undefined : hud.toggleCards();
    }
    play = null;
    hud.closeCards();
    if (id === 'x-knights') return startIntent('knights');
    if (id === 'x-rampart') return startIntent('rampart');
    if (id === 'moveShip') return startIntent('move_ship');
    const next = MODES[id] ?? null;
    mode = mode === next ? null : next;
    intent = null;
    // on a small screen a sheet would cover the lit spots
    if (mode) hud.closeSheets();
    refresh();
  }

  function onPick(p: Pick): void {
    if (busy()) return;
    if (fix) {
      const f = fixes.get(pickKey(p));
      if (f) correct(f);
      return;
    }
    if (play) {
      const pick = cardStep(table.state, play, name)?.spots.get(pickKey(p));
      if (pick !== undefined) pickForCard(pick);
      return;
    }
    if (intent) return choose({ kind: p.kind, id: p.id });
    const offers = pickable.get(pickKey(p)) ?? [];
    const [a] = offers;
    if (!a) return;
    if (offers.length > 1) {
      // the edge takes a road or a ship: ask before placing either
      intent = { id: 'route', chosen: [], edge: p.id };
      return refresh();
    }
    commit(a);
  }

  function pickForCard(pick: CardPick): void {
    if (!play || busy()) return;
    play = { ...play, picks: [...play.picks, pick] };
    stepCard();
  }

  /** Plays the open card as soon as nothing is left to choose. */
  function stepCard(): void {
    const done = play && cardStep(table.state, play, name)?.done;
    if (done) commit(done);
    else refresh();
  }

  function startIntent(id: IntentId | 'knights', chosen: readonly Step[] = []): void {
    if (busy()) return;
    mode = null;
    intent = { id, chosen };
    advance();
  }

  function advance(): void {
    const n = intent ? stepsFor(intent, legalNow(), table.state.phase, isSea) : null;
    if (n?.done) {
      intent = null;
      commit(n.done);
      return;
    }
    if (!n && intent?.id !== 'knights') intent = null;
    refresh();
  }

  function choose(step: Step): void {
    if (!intent || busy()) return;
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
      if (a) commit(a);
      else refresh();
      return;
    }
    intent = { id: intent.id, chosen: [...intent.chosen, step] };
    advance();
  }

  // ---------- corrections ----------
  const countFix = (id: FixCount, n: number): Fix =>
    id === 'medals' || id === 'army'
      ? { what: id, count: n }
      : id === 'raiders'
        ? { what: 'raiders', step: n }
        : { what: 'level', track: id, level: n };

  function correct(f: Fix): void {
    if (fix) commit({ type: 'correct', player: fix.seat, fix: f });
  }

  const startFix = (): void => {
    play = null;
    hud.closeCards();
    intent = null;
    mode = null;
    hud.closeResults();
    hud.closeSheets();
    fix = {
      seat: actor(),
      tool: 'road',
      level: 1,
      active: false,
      track: 'commerce',
      token: 8,
    };
    refresh();
  };

  function fixView(f: FixState): FixView {
    const s = table.state;
    const levels = s.exp?.improvements[f.seat];
    const may = (award: 'longestRoad' | 'largestArmy', on: boolean): boolean =>
      applyAction(s, { type: 'correct', player: f.seat, fix: { what: 'award', award, on } }).ok;
    return {
      ...f,
      tools: fixTools(s),
      any: fixes.size > 0,
      counts: s.exp
        ? [
            ...TRACKS.map((k: Track) => ({ id: k, n: levels?.[k] ?? 0, max: 5 })),
            { id: 'medals' as const, n: s.exp.medals[f.seat] ?? 0, max: 20 },
            { id: 'raiders' as const, n: s.exp.raiders, max: 6 },
          ]
        : [{ id: 'army' as const, n: s.players[f.seat]?.knightsPlayed ?? 0, max: 20 }],
      awards: (s.exp ? (['longestRoad'] as const) : (['longestRoad', 'largestArmy'] as const)).map(
        (id) => {
          const on = s.awards[id] === f.seat;
          return { id, on, can: may(id, !on) };
        },
      ),
    };
  }

  // ---------- dialogs ----------
  const facing = (p: PlayerId): string => (hud.across(p) ? 'flip' : '');

  function askWin(): void {
    const p = table.state.current;
    const legal = getLegalActions(table.state, p).find((a) => a.type === 'declare_win');
    if (!legal) return;
    open(
      confirmDialog({
        title: t('table.win'),
        text: t('table.winAsk', { name: name(p) }),
        yes: t('table.win'),
        act: 'tb-win-yes',
        cls: facing(p),
        onYes: () => {
          hud.closeResults();
          commit(legal);
        },
      }),
    );
  }

  function askFresh(): void {
    open(
      confirmDialog({
        title: t('table.newGame'),
        text: t('table.newConfirm'),
        yes: t('table.newGame'),
        act: 'tb-new-yes',
        cls: facing(actor()),
        onYes: () => o.onRestart(),
      }),
    );
  }

  function syncClosing(): void {
    const winner = table.state.phase === 'game_over' ? table.state.winner : null;
    if (winner === null && !ended) {
      closing?.close();
      closing = null;
      return;
    }
    if (closing || busy()) return;
    const played = lived(table.log).flatMap((e) => e.events);
    closing = open(
      closingDialog(model([]), winner, countRolls(played), winner !== null && hud.across(winner), {
        back: () => {
          closing?.close();
          closing = null;
          ended = false;
          if (winner !== null) undo();
        },
        fresh: askFresh,
        menu: o.onMenu,
      }),
    );
  }

  function openSettings(): void {
    const setLook = (next: TableLook) => {
      look = next;
      saveTableLook(look);
      hud.setLook(look);
      refresh();
    };
    const extras = EXTRAS.filter((x) => isX || (x !== 'raid' && x !== 'growth'));
    const m: Modal = settingsDialog(
      settings,
      {
        change: (next) => {
          settings = next;
          o.changeSettings(next);
          applySettings();
        },
        help: () => open(tableGuide(isX ? 'expansion' : 'base')),
        menu: o.onMenu,
      },
      {
        speed: false,
        more: [
          button(
            t('table.fix'),
            () => {
              m.close();
              startFix();
            },
            'btn big',
            { attrs: { 'data-act': 'tb-fix' } },
          ),
          options({
            name: 'tb-around',
            legend: t('table.order'),
            values: ['side', 'around'] as const,
            value: look.around ? 'around' : 'side',
            label: (v) => t(v === 'around' ? 'table.around' : 'table.oneSide'),
            kind: 'segment',
            onChange: (v) => setLook({ ...look, around: v === 'around' }),
          }).el,
          h('h3', { text: t('table.show') }),
          h(
            'div',
            { cls: 'switches' },
            ...extras.map(
              (x) =>
                toggle({
                  id: `tb-show-${x}`,
                  label: t(`table.show.${x}`),
                  on: !look.hidden.includes(x),
                  onChange: (on) =>
                    setLook({
                      ...look,
                      hidden: on ? look.hidden.filter((y) => y !== x) : [...look.hidden, x],
                    }),
                }).el,
            ),
          ),
        ],
        buttons: [
          button(
            t('table.end'),
            () => {
              m.close();
              ended = true;
              syncClosing();
            },
            'btn',
            { attrs: { 'data-act': 'tb-end' } },
          ),
          button(
            t('table.newGame'),
            () => {
              m.close();
              askFresh();
            },
            'btn',
            { attrs: { 'data-act': 'tb-new' } },
          ),
        ],
      },
    );
    m.el.classList.add('table-settings');
    if (hud.across(actor())) m.el.querySelector('.modal')?.classList.add('flip');
    open(m);
  }

  // ---------- what the screen tells ----------
  const has = (legal: readonly Action[], id: IntentId): boolean =>
    legal.some((a) => intentOf(a, table.state.phase, isSea) === id);

  /** Why a tile does nothing now, or null when it works. */
  function whyNot(id: TableTileId, legal: readonly Action[]): string | null {
    const s = table.state;
    if (id === 'undo')
      return canUndo(table) ? null : t(s.lastRoll === null ? 'table.undoNone' : 'table.undoRoll');
    if (id === 'develop') return null;
    if (id === 'card')
      return s.phase === 'main' || (s.phase === 'roll' && builder === null)
        ? null
        : t(s.phase === 'roll' ? 'table.rollFirst' : 'table.finishFirst');
    const type = BUILDS[id];
    const works = type
      ? legal.some((a) => a.type === type)
      : id === 'x-knights'
        ? KNIGHT_INTENTS.some((k) => has(legal, k))
        : has(legal, id === 'x-rampart' ? 'rampart' : 'move_ship');
    if (works) return null;
    if (s.phase === 'roll') {
      const between = specialBuildSeats(s).includes(actor());
      if (!between || id === 'moveShip') return t('table.rollFirst');
    } else if (s.phase !== 'main') return t('table.finishFirst');
    const left = s.players[actor()]?.piecesLeft;
    const pieces =
      id === 'road' || id === 'settlement' || id === 'city'
        ? left?.[id]
        : id === 'ship'
          ? seatView(table, [], actor()).pieces.ship
          : undefined;
    return t(pieces === 0 ? 'build.none' : 'spot.none');
  }

  function tiles(legal: readonly Action[]): TileView[] {
    if (table.state.phase.startsWith('setup')) return [tile('undo', legal)];
    const ids: readonly TableTileId[] = [
      'road',
      ...(isSea ? (['ship'] as const) : []),
      'settlement',
      'city',
      ...(isX ? (['x-knights', 'x-rampart'] as const) : []),
      ...(isSea ? (['moveShip'] as const) : []),
      ...(isX ? (['develop'] as const) : []),
      'card',
      'undo',
    ];
    return ids.map((id) => tile(id, legal));
  }
  const tile = (id: TableTileId, legal: readonly Action[]): TileView => ({
    id,
    why: whyNot(id, legal),
    on: id === 'card' ? play !== null : MODES[id] !== undefined && MODES[id] === mode,
  });

  /** The line under the name: the one thing to do now. */
  function lineOf(legal: readonly Action[]): string {
    const s = table.state;
    switch (s.phase) {
      case 'setup_forward':
      case 'setup_backward':
        if (s.setup.pendingRoadFrom !== null)
          return t(
            legal.some((a) => a.type === 'place_setup_ship')
              ? 'status.setupRoute'
              : 'status.setupRoad',
          );
        return t(
          isX && s.phase === 'setup_backward' ? 'table.setupCity' : 'status.setupSettlement',
        );
      case 'roll':
        return builder === null
          ? t('status.roll')
          : t('table.buildOnly', { name: name(s.current) });
      case 'move_robber':
        return t('status.robber');
      case 'road_building':
        return t(isSea ? 'status.routeBuilding' : 'status.roadBuilding');
      case 'main': {
        if (mode && mode !== 'route') return t('status.place', { what: t(`hud.${mode}`) });
        return handsLeft(lived(table.log).at(-1)?.events ?? [], name) ?? t('table.main');
      }
      case 'game_over':
        return t('status.won', { name: name(s.winner ?? s.current) });
      default:
        return t('status.choice');
    }
  }

  function noteOf(): string {
    const s = table.state;
    if (s.phase.startsWith('setup')) {
      const n = seats.length;
      const second = s.setup.step >= n;
      return t(second ? 'table.setupStep2' : 'table.setupStep1', {
        n: (s.setup.step % n) + 1,
        max: n,
      });
    }
    if (s.phase !== 'main') return '';
    const good = seatView(table, [], s.current).rates.filter(([, n]) => n < 4);
    if (good.length === 0) return '';
    // one harbour for everything is one price, not a list of eight
    const [first] = good;
    const all = good.length === (isX ? 8 : 5) && good.every(([, n]) => n === first?.[1]);
    return t('table.rates', {
      rates: all
        ? `${first?.[1] ?? 4}:1`
        : good.map(([c, n]) => t('table.rate', { card: cardName(c), n })).join(t('log.sep')),
    });
  }

  const logLines = (): string[] => {
    const say = (events: readonly GameEvent[]) =>
      events.flatMap((e) => describeEvent(e, isSea, name) ?? []);
    return table.log.flatMap((e) => (e.kind === 'undo' ? [t('log.undone')] : say(e.events)));
  };

  function choiceModel(legal: readonly Action[]): ChoiceModel | null {
    if (play && !busy()) return cardStep(table.state, play, name)?.model ?? null;
    if (!intent || busy()) return null;
    return choiceOf(intent, legal, { phase: table.state.phase, sea: isSea, gold: 0, name });
  }

  function model(legal: readonly Action[]): TableModel {
    const s = table.state;
    const done = lived(table.log);
    const p = actor();
    const due = paymentOf(done);
    const setup = s.phase.startsWith('setup');
    const between = s.phase === 'roll' ? specialBuildSeats(s) : [];
    const own = getLegalActions(s, s.current);
    const next = own.find((a) => a.type === 'roll_dice' || a.type === 'end_turn');
    return {
      turn: s.turnNumber,
      target: victoryTarget(s),
      seats: seats.map((x) => seatView(table, done, x)),
      current: s.current,
      actor: p,
      title: t(builder === null ? 'table.turn' : 'table.builds', { name: name(p) }),
      line: lineOf(legal),
      note: noteOf(),
      pay: due ? { name: due.player === p ? '' : name(due.player), cards: due.cards } : null,
      setup,
      thrown: lastThrow(s, done),
      builders: between.map((id) => ({ id, on: id === p })),
      tiles: tiles(legal),
      main:
        setup || s.phase === 'game_over'
          ? null
          : {
              id: s.phase === 'roll' ? 'roll' : 'endTurn',
              why: fix ? t('table.finishFirst') : next ? null : t('table.finishFirst'),
            },
      undo: whyNot('undo', legal),
      win: own.some((a) => a.type === 'declare_win'),
      choice: choiceModel(legal),
      raid: s.exp
        ? {
            step: s.exp.raiders,
            strength: raiderStrength(s),
            defense: contributions(s).reduce((n, c) => n + c, 0),
          }
        : null,
      growth: s.exp
        ? TRACKS.map((track) => ({
            track,
            level: s.exp?.improvements[p]?.[track] ?? 0,
            cost: improveCost(s, p, track),
            why: legal.some((a) => a.type === 'improve' && a.track === track)
              ? null
              : s.phase === 'main' || between.includes(p)
                ? t('x.needsCity')
                : t(s.phase === 'roll' ? 'table.rollFirst' : 'table.finishFirst'),
          }))
        : [],
      fix: fix ? fixView(fix) : null,
      log: logLines(),
    };
  }

  /** A question the engine waits on opens by itself, and one it no longer asks goes away. */
  function syncIntent(legal: readonly Action[]): void {
    if (legal.length === 0) return;
    if (has(legal, 'prompt')) {
      if (intent?.id !== 'prompt') intent = { id: 'prompt', chosen: [] };
    } else if (has(legal, 'blockade')) {
      if (intent?.id !== 'blockade') intent = { id: 'blockade', chosen: [] };
    }
    if (!intent || intent.id === 'knights') return;
    const gone =
      intent.id === 'route'
        ? routesOn(intent.edge, legal).length === 0
        : !stepsFor(intent, legal, table.state.phase, isSea);
    if (gone) intent = null;
  }

  function refresh(): void {
    if (stopped || aloft) return;
    const legal = legalNow();
    if (play && !busy() && !cardStep(table.state, play, name)) play = null;
    if (!play) syncIntent(legal);
    if (table.state.phase === 'road_building') mode = 'route';
    fixes = fix && !busy() ? fixSpots(table.state, fix) : new Map();
    if (fix) renderer.setHighlights(toTargets(fixes), onPick);
    else {
      const laid = play && !busy() ? cardStep(table.state, play, name) : null;
      const steps = intent ? stepsFor(intent, legal, table.state.phase, isSea) : null;
      pickable = laid
        ? new Map([...laid.spots.keys()].map((key) => [key, []] as const))
        : !intent
          ? pickableActions(legal, mode)
          : new Map<string, readonly Action[]>(
              intent.id === 'route'
                ? [[`edge:${intent.edge}`, routesOn(intent.edge, legal)] as const]
                : (steps?.next ?? []).flatMap((s) =>
                    s.kind === 'opt' ? [] : [[stepKey(s), []] as const],
                  ),
            );
      renderer.setHighlights(toTargets(pickable), intent?.id === 'route' ? null : onPick);
    }
    hud.update(model(legal));
    refit();
    syncClosing();
  }

  /** The free sea depends on what is shown around it: fit the map to it when it changes. */
  function refit(): void {
    const now = JSON.stringify(hud.insets());
    if (now === room) return;
    room = now;
    renderer.fit();
  }

  // the table is busy until its island lies there
  inflight += 1;
  refresh();
  pending = o.onReady().then(async () => {
    if (o.fresh && !stopped) {
      const laid = renderer.open();
      await new Promise<void>((done) => opening(hud.root, done));
      renderer.finish();
      await laid;
    }
    inflight -= 1;
    refresh();
    // whoever reloads before the cards are handed out still finds what to hand out
    if (!stopped && !look.hidden.includes('results') && justHappened(table.state, lived(table.log)))
      showResults();
  });

  // Test hooks: only with ?dev=1, never part of normal play.
  if (o.dev)
    Object.assign(window, {
      __tb: {
        renderer,
        table: () => table,
        busy,
        actor,
        legal: legalNow,
        targets: () => (fix ? toTargets(fixes) : toTargets(pickable)),
        spot: (p: Pick) => renderer.spotOnScreen(p),
        commit,
        capitals: () => capitalsDue(table.state),
        costs: BUILD_COSTS,
      },
    });

  const sleep = stayAwake();
  return {
    destroy() {
      stopped = true;
      sleep();
      motion.removeEventListener('change', applySettings);
      for (const m of dialogs) m.close();
      renderer.destroy();
      hud.destroy();
    },
  };
}
