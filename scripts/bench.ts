import {
  type Bot,
  type BotRng,
  createBotRng,
  createHeuristicBot,
  createRandomBot,
  decideSync,
  nextActor,
} from '../src/bots';
import { applyAction, createGame, getLegalActions, viewFor, type GameState } from '../src/engine';

const arg = (name: string, def: number): number => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : def;
};
const GAMES = arg('games', 500);
const SEED = arg('seed', 1);
const CAP = 500;

interface Stats {
  wins: number; // by the heuristic seat (mode A) or any player (mode B)
  completed: number;
  capped: number;
  turns: number[];
  decisionMs: number[];
  fallbacks: number;
  engineErrors: number;
}

/** `heuristicSeats(g)` says which seats get a HeuristicBot in game g; everyone else is random. */
function run(label: string, heuristicSeats: (g: number) => number[]): Stats {
  const st: Stats = {
    wins: 0,
    completed: 0,
    capped: 0,
    turns: [],
    decisionMs: [],
    fallbacks: 0,
    engineErrors: 0,
  };
  for (let g = 0; g < GAMES; g++) {
    const seed = SEED + g;
    const hs = heuristicSeats(g);
    let s: GameState = createGame({ seed });
    const bots: Bot[] = [0, 1, 2, 3].map((p) =>
      hs.includes(p) ? createHeuristicBot() : createRandomBot(),
    );
    const rngs: BotRng[] = [0, 1, 2, 3].map((p) => createBotRng(seed * 31 + p + 1));
    while (s.phase !== 'game_over' && s.turnNumber <= CAP) {
      const who = nextActor(s);
      const legal = getLegalActions(s, who);
      const view = viewFor(s, who);
      const t0 = performance.now();
      const d = decideSync(bots[who] as Bot, view, legal, rngs[who] as BotRng);
      if (hs.includes(who)) st.decisionMs.push(performance.now() - t0);
      if (d.fallback) st.fallbacks++;
      const r = applyAction(s, d.action);
      if (!r.ok) {
        st.engineErrors++;
        break;
      }
      s = r.state;
    }
    if (s.phase === 'game_over') {
      st.completed++;
      st.turns.push(s.turnNumber);
      if (s.winner !== null && (hs.length === 4 || hs.includes(s.winner))) st.wins++;
    } else st.capped++;
  }
  console.log(`\n== ${label} (${GAMES} games, seeds ${SEED}..${SEED + GAMES - 1}) ==`);
  return st;
}

const pct = (xs: number[], q: number): number => {
  const a = [...xs].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(a.length * q))] ?? 0;
};
const avg = (xs: number[]): number => (xs.length ? xs.reduce((n, x) => n + x, 0) / xs.length : 0);
const mark = (ok: boolean): string => (ok ? 'PASS' : 'FAIL');

const t0 = Date.now();
const a = run('1 HeuristicBot vs 3 RandomBots (heuristic seat rotates)', (g) => [g % 4]);
const winRate = (a.wins / GAMES) * 100;
console.log(
  `heuristic wins: ${a.wins}/${GAMES} = ${winRate.toFixed(1)}%   [${mark(winRate >= 85)} >= 85%]`,
);
console.log(`completed ${a.completed}, capped ${a.capped}, avg turns ${avg(a.turns).toFixed(1)}`);

const b = run('4 HeuristicBots', () => [0, 1, 2, 3]);
const capPct = (b.capped / GAMES) * 100;
const avgTurns = avg(b.turns);
console.log(
  `avg turns (completed): ${avgTurns.toFixed(1)}   [${mark(avgTurns >= 60 && avgTurns <= 140)} 60..140]`,
);
console.log(
  `capped at ${CAP} turns: ${b.capped} = ${capPct.toFixed(2)}%   [${mark(capPct <= 2)} <= 2%]`,
);

const ms = [...a.decisionMs, ...b.decisionMs];
const p95 = pct(ms, 0.95);
console.log(
  `\ndecision time over ${ms.length} heuristic decisions: avg ${avg(ms).toFixed(2)} ms, p95 ${p95.toFixed(2)} ms, p99 ${pct(ms, 0.99).toFixed(2)} ms, max ${ms.reduce((m, x) => Math.max(m, x), 0).toFixed(1)} ms   [${mark(p95 < 50)} p95 < 50 ms]`,
);
const bad = a.fallbacks + b.fallbacks + a.engineErrors + b.engineErrors;
console.log(
  `illegal actions: ${a.fallbacks + b.fallbacks} bot answers outside the legal list, ${a.engineErrors + b.engineErrors} engine errors   [${mark(bad === 0)} 0]`,
);
console.log(`total time ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exitCode = 0;
