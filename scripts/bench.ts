import {
  type Bot,
  type BotRng,
  type Difficulty,
  createBot,
  createBotRng,
  createRandomBot,
  decideSync,
  isDifficulty,
  nextActor,
} from '../src/bots';
import { applyAction, createGame, getLegalActions, viewFor, type GameState } from '../src/engine';

const flag = (name: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const GAMES = Number(flag('games') ?? 500);
const SEED = Number(flag('seed') ?? 1);
const MODE = flag('mode') === 'expansion' ? 'expansion' : 'base';
const CAP = Number(flag('cap') ?? (MODE === 'expansion' ? 600 : 500));
/** Comma list of levels, one per seat, e.g. normal,easy,easy,easy (or "random"). Seat 0 is the subject. */
const MATCHUP = (flag('matchup') ?? 'normal,normal,normal,normal').split(',');
if (MATCHUP.length !== 4 || !MATCHUP.every((l) => l === 'random' || isDifficulty(l)))
  throw new Error('--matchup needs four levels from easy|normal|hard|random');

const pct = (xs: number[], q: number): number => {
  const a = [...xs].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(a.length * q))] ?? 0;
};
const avg = (xs: number[]): number => (xs.length ? xs.reduce((n, x) => n + x, 0) / xs.length : 0);

const subjectWins: number[] = [];
const turns: number[] = [];
const ms: Record<string, number[]> = {};
let capped = 0;
let illegal = 0;
let errors = 0;
const t0 = Date.now();

for (let g = 0; g < GAMES; g++) {
  const seed = SEED + g;
  // the subject's seat rotates so board position does not decide the result
  const rot = g % 4;
  const level = (seat: number) => MATCHUP[(seat - rot + 4) % 4] as string;
  let s: GameState = createGame(MODE === 'expansion' ? { seed, mode: 'expansion' } : { seed });
  const bots: Bot[] = [0, 1, 2, 3].map((p) =>
    level(p) === 'random' ? createRandomBot() : createBot(level(p) as Difficulty),
  );
  const rngs: BotRng[] = [0, 1, 2, 3].map((p) => createBotRng(seed * 31 + p + 1));
  while (s.phase !== 'game_over' && s.turnNumber <= CAP) {
    const who = nextActor(s);
    const legal = getLegalActions(s, who);
    const view = viewFor(s, who);
    const t = performance.now();
    const d = decideSync(bots[who] as Bot, view, legal, rngs[who] as BotRng);
    (ms[level(who)] ??= []).push(performance.now() - t);
    if (d.fallback) illegal++;
    const r = applyAction(s, d.action);
    if (!r.ok) {
      errors++;
      break;
    }
    s = r.state;
  }
  if (s.phase === 'game_over') {
    turns.push(s.turnNumber);
    subjectWins.push(
      s.winner !== null && level(s.winner) === MATCHUP[0] && s.winner === rot ? 1 : 0,
    );
  } else capped++;
}

const wins = subjectWins.reduce((a, b) => a + b, 0);
const all = Object.values(ms).flat();
console.log(
  `mode=${MODE} matchup=${MATCHUP.join(',')} games=${GAMES} seeds=${SEED}..${SEED + GAMES - 1}`,
);
console.log(
  `seat-0 subject (${MATCHUP[0]}) wins: ${wins}/${GAMES} = ${((wins / GAMES) * 100).toFixed(1)}%  (fair share 25%)`,
);
console.log(
  `avg turns (completed): ${avg(turns).toFixed(1)}; capped: ${capped} (${((capped / GAMES) * 100).toFixed(1)}%)`,
);
for (const [lvl, xs] of Object.entries(ms))
  console.log(
    `decision ms [${lvl}]: n=${xs.length} avg ${avg(xs).toFixed(2)} p95 ${pct(xs, 0.95).toFixed(2)} p99 ${pct(xs, 0.99).toFixed(2)} max ${xs.reduce((m, x) => Math.max(m, x), 0).toFixed(1)}`,
  );
console.log(
  `overall p95 ${pct(all, 0.95).toFixed(2)} ms; illegal answers ${illegal}; engine errors ${errors}`,
);
console.log(`time ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exitCode = illegal + errors > 0 ? 1 : 0;
