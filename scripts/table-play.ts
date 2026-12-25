/** A random table: plays through the session, and checks the rules after every step. */
import {
  canUndo,
  checkInvariants,
  choiceActor,
  getLegalActions,
  applyAction,
  parseTableSession,
  startTable,
  stepTable,
  tableSessionToText,
  topologyFor,
  undoTable,
  TRACKS,
  type Action,
  type Fix,
  type GameMode,
  type PlayerId,
  type TableSession,
} from '../src/engine';
import { createBotRng } from '../src/bots';

export interface TableSetup {
  readonly seats: number;
  readonly hexes: 19 | 30;
  readonly islands: boolean;
  readonly mode: GameMode;
}

/** Every number of seats, both rule sets, with and without islands: 20 kinds of table. */
export const TABLE_SETUPS: readonly Omit<TableSetup, 'hexes'>[] = [2, 3, 4, 5, 6].flatMap((seats) =>
  (['base', 'expansion'] as const).flatMap((mode) =>
    [false, true].map((islands) => ({ seats, mode, islands })),
  ),
);

export interface TableResult {
  readonly turns: number;
  readonly steps: number;
  readonly won: boolean;
  /** What went wrong first, or null. */
  readonly problem: string | null;
  readonly tally: Readonly<Record<string, number>>;
}

export function playTable(setup: TableSetup, seed: number, cap: number): TableResult {
  const rng = createBotRng(seed);
  const upTo = (n: number): number => rng.int(n);
  const roll = (): number => rng.int(1000) / 1000;
  const pick = <T>(xs: readonly T[]): T => xs[upTo(xs.length)] as T;
  const tally: Record<string, number> = {};
  const count = (key: string) => (tally[key] = (tally[key] ?? 0) + 1);
  const { seats, ...shape } = setup;
  let t: TableSession = startTable({
    ...shape,
    seed,
    names: Array.from({ length: seats }, (_, i) => `p${i}`),
  });
  /** The bytes of each state undo may return to, oldest first. */
  let past: string[] = [];
  let steps = 0;
  const end = (problem: string | null): TableResult => ({
    turns: t.state.turnNumber,
    steps,
    won: t.state.phase === 'game_over',
    problem: problem === null ? null : `step ${steps}: ${problem}`,
    tally,
  });

  const topo = topologyFor(t.state.board);
  const randomFix = (p: PlayerId): Fix => {
    const vertex = upTo(topo.vertexPos.length);
    const edge = upTo(topo.edgeVertices.length);
    const hex = upTo(topo.hexes.length);
    const on = roll() < 0.5;
    const mine = t.state.vertices.flatMap((b, v) => (b?.owner === p ? [v] : []));
    const home = mine.length > 0 ? pick(mine) : vertex;
    return pick<Fix>([
      { what: 'road', edge, on },
      { what: 'ship', edge, on },
      { what: 'building', vertex, kind: on ? 'settlement' : 'city' },
      { what: 'building', vertex: home, kind: pick([null, 'settlement', 'city']) },
      { what: 'rampart', vertex: home, on },
      { what: 'knight', vertex, level: pick([0, 1, 2, 3] as const), active: on },
      { what: on ? 'robber' : 'pirate', hex },
      { what: 'caravan', hex: on ? hex : null },
      { what: 'capital', track: pick(TRACKS), vertex: on ? home : null },
      { what: 'token', hex, token: pick([2, 3, 4, 5, 6, 8, 9, 10, 11, 12]) },
      { what: 'level', track: pick(TRACKS), level: upTo(6) },
      { what: on ? 'medals' : 'army', count: upTo(5) },
      { what: 'raiders', step: upTo(7) },
      { what: 'award', award: on ? 'longestRoad' : 'largestArmy', on: roll() < 0.5 },
    ]);
  };

  while (t.state.phase !== 'game_over' && t.state.turnNumber <= cap) {
    const s = t.state;
    steps++;
    if (canUndo(t) && roll() < 0.06) {
      t = undoTable(t) as TableSession;
      if (JSON.stringify(t.state) !== past.pop()) return end('undo changed the state');
      count('undo');
      continue;
    }
    const between = seats >= 5 && s.phase === 'roll' && roll() < 0.5;
    const who = (
      s.phase === 'exp_choice' ? choiceActor(s) : between ? upTo(seats) : s.current
    ) as PlayerId;
    let legal = getLegalActions(s, who);
    if (legal.length === 0) {
      if (who === s.current || s.phase === 'exp_choice') return end(`nothing to do in ${s.phase}`);
      legal = getLegalActions(s, s.current);
    }
    // now and then the whole list must be playable, not only the action taken
    if (roll() < 0.03)
      for (const a of legal)
        if (!applyAction(s, a).ok) return end(`legal but refused: ${JSON.stringify(a)}`);
    let action: Action;
    const chance = roll();
    const anyone = upTo(seats) as PlayerId;
    if (chance < 0.04) action = { type: 'correct', player: anyone, fix: randomFix(anyone) };
    else if (chance < 0.05) action = { type: 'add_points', player: anyone, amount: pick([1, -1]) };
    else {
      // a type first, or the long lists (roads, star charts) would crowd out the rest
      const types = [...new Set(legal.map((a) => a.type))];
      const turn = types.find((x) => x === 'end_turn');
      const type = turn !== undefined && roll() < 0.35 ? turn : pick(types);
      const same = legal.filter((a) => a.type === type);
      const card = same.length > 0 && same[0]?.type === 'play_boon' ? pick(same) : null;
      const cards =
        card && 'card' in card ? [...new Set(same.map((a) => 'card' in a && a.card))] : [];
      const chosen = cards.length > 0 ? pick(cards) : null;
      action = pick(chosen === null ? same : same.filter((a) => 'card' in a && a.card === chosen));
    }
    const free = action.type === 'correct' || action.type === 'add_points';
    const r = stepTable(t, action);
    if (!r.ok) {
      if (!free) return end(`refused ${JSON.stringify(action)}: ${r.error.code}`);
      count(`${action.type}_refused`);
      continue;
    }
    const before = JSON.stringify(s);
    t = r.session;
    past = t.steps.length === 0 ? [] : [...past, before];
    for (const e of r.events) count(e.type === 'built' ? `built_${e.piece}` : e.type);
    const bad = checkInvariants(t.state);
    if (bad.length > 0) return end(`${JSON.stringify(action)} broke: ${bad.join('; ')}`);
  }
  const saved = parseTableSession(tableSessionToText(t));
  if (!saved.ok || JSON.stringify(saved.session) !== JSON.stringify(t))
    return end('the session did not survive saving');
  return end(null);
}
