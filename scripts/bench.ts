/**
 * Bot benchmark.
 *   npm run bench -- --games 500 --seed 1 [--mode expansion] [--map fog_reach] \
 *     [--matchup normal,easy,easy,easy] [--cap 800] [--from 0] [--out shard.json]
 *   npm run bench -- --merge a.json,b.json     # one report from shards of the same run
 * Game number g plays seed `seed + g` with the matchup rotated by g seats, so shards
 * (--from) add up to exactly the unsharded run.
 */
import { readFileSync, writeFileSync } from 'node:fs';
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
import {
  applyAction,
  createGame,
  getLegalActions,
  viewFor,
  MAP_IDS,
  type GameState,
} from '../src/engine';

const flag = (name: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

interface Game {
  readonly g: number;
  readonly capped: boolean;
  readonly turns: number;
  /** Winning seat, or null when capped. */
  readonly winner: number | null;
  /** The seat of the first entry of the matchup won. */
  readonly subject: boolean;
  readonly ships: number;
  /** Island bonuses paid, over all players. */
  readonly islands: number;
  /** The winner was paid at least one island bonus: settled beyond their home islands. */
  readonly winnerSailed: boolean;
  readonly illegal: number;
  readonly errors: number;
}
interface Shard {
  readonly label: string;
  readonly matchup: readonly string[];
  readonly games: Game[];
  readonly ms: Record<string, number[]>;
}

const pct = (xs: readonly number[], q: number): number => {
  const a = [...xs].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(a.length * q))] ?? 0;
};
const sum = (xs: readonly number[]): number => xs.reduce((n, x) => n + x, 0);
const avg = (xs: readonly number[]): number => (xs.length ? sum(xs) / xs.length : 0);
const share = (n: number, of: number): string => (of ? `${((n / of) * 100).toFixed(1)}%` : '-');

function play(): Shard {
  const games = Number(flag('games') ?? 500);
  const from = Number(flag('from') ?? 0);
  const seed0 = Number(flag('seed') ?? 1);
  const mode = flag('mode') === 'expansion' ? 'expansion' : 'base';
  const map = flag('map');
  if (map !== undefined && !MAP_IDS.includes(map)) throw new Error(`unknown map ${map}`);
  const cap = Number(
    flag('cap') ?? (map !== undefined ? 800 : mode === 'expansion' ? 600 : 500),
  );
  // one level per seat; the first is the subject whose wins are counted
  const matchup = (flag('matchup') ?? 'normal,normal,normal,normal').split(',');
  if (matchup.length !== 4 || !matchup.every((l) => l === 'random' || isDifficulty(l)))
    throw new Error('--matchup needs four levels from easy|normal|hard|random');

  const out: Shard = {
    label: `map=${map ?? 'none'} mode=${mode} matchup=${matchup.join(',')} seed=${seed0} cap=${cap}`,
    matchup,
    games: [],
    ms: {},
  };
  for (let g = from; g < from + games; g++) {
    const seed = seed0 + g;
    // the subject's seat rotates so board position does not decide the result
    const rot = g % 4;
    const level = (seat: number) => matchup[(seat - rot + 4) % 4] as string;
    let s: GameState = createGame({
      seed,
      ...(mode === 'expansion' ? { mode } : {}),
      ...(map !== undefined ? { map } : {}),
    });
    const bots: Bot[] = [0, 1, 2, 3].map((p) =>
      level(p) === 'random' ? createRandomBot() : createBot(level(p) as Difficulty),
    );
    const rngs: BotRng[] = [0, 1, 2, 3].map((p) => createBotRng(seed * 31 + p + 1));
    let ships = 0;
    let illegal = 0;
    let errors = 0;
    while (s.phase !== 'game_over' && s.turnNumber <= cap) {
      const who = nextActor(s);
      const legal = getLegalActions(s, who);
      const view = viewFor(s, who);
      const t = performance.now();
      const d = decideSync(bots[who] as Bot, view, legal, rngs[who] as BotRng);
      (out.ms[level(who)] ??= []).push(Math.round((performance.now() - t) * 100) / 100);
      if (d.fallback) illegal++;
      const r = applyAction(s, d.action);
      if (!r.ok) {
        errors++;
        break;
      }
      for (const e of r.events)
        if (e.type === 'ship_built' || e.type === 'setup_ship_placed') ships++;
      s = r.state;
    }
    const won = s.phase === 'game_over';
    out.games.push({
      g,
      capped: !won,
      turns: s.turnNumber,
      winner: won ? s.winner : null,
      subject: won && s.winner === rot,
      ships,
      islands: sum((s.sea?.bonus ?? []).map((b) => b.length)),
      winnerSailed: won && s.winner !== null && (s.sea?.bonus[s.winner]?.length ?? 0) > 0,
      illegal,
      errors,
    });
  }
  return out;
}

function report({ label, matchup, games, ms }: Shard): void {
  const n = games.length;
  const done = games.filter((x) => !x.capped);
  const wins = done.filter((x) => x.subject).length;
  const capped = n - done.length;
  console.log(`${label} games=${n}`);
  console.log(`subject (${matchup[0]}) wins: ${wins}/${n} = ${share(wins, n)}  (fair share 25%)`);
  console.log(
    `win share per seat: ${[0, 1, 2, 3].map((p) => `${p}=${share(done.filter((x) => x.winner === p).length, n)}`).join(' ')}`,
  );
  console.log(
    `avg turns (completed): ${avg(done.map((x) => x.turns)).toFixed(1)}; median ${pct(
      done.map((x) => x.turns),
      0.5,
    )}; capped: ${capped} (${share(capped, n)})`,
  );
  console.log(
    `ships built per game: ${avg(games.map((x) => x.ships)).toFixed(1)}; island bonuses per game: ${avg(games.map((x) => x.islands)).toFixed(2)}; winners with a second island: ${share(done.filter((x) => x.winnerSailed).length, done.length)}`,
  );
  for (const [lvl, xs] of Object.entries(ms))
    console.log(
      `decision ms [${lvl}]: n=${xs.length} avg ${avg(xs).toFixed(2)} p95 ${pct(xs, 0.95).toFixed(2)} p99 ${pct(xs, 0.99).toFixed(2)} max ${xs.reduce((m, x) => Math.max(m, x), 0).toFixed(1)}`,
    );
  console.log(
    `illegal answers ${sum(games.map((x) => x.illegal))}; engine errors ${sum(games.map((x) => x.errors))}`,
  );
}

const merge = flag('merge');
let result: Shard;
if (merge !== undefined) {
  const parts = merge.split(',').map((f) => JSON.parse(readFileSync(f, 'utf8')) as Shard);
  const first = parts[0] as Shard;
  if (parts.some((p) => p.label !== first.label)) throw new Error('shards of different runs');
  const ms: Record<string, number[]> = {};
  for (const p of parts)
    for (const [k, v] of Object.entries(p.ms)) {
      const into = (ms[k] ??= []);
      for (const x of v) into.push(x);
    }
  result = { ...first, games: parts.flatMap((p) => p.games), ms };
  if (new Set(result.games.map((x) => x.g)).size !== result.games.length)
    throw new Error('shards overlap');
} else {
  const t0 = Date.now();
  result = play();
  console.log(`time ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  const out = flag('out');
  if (out !== undefined) writeFileSync(out, JSON.stringify(result));
}
report(result);
process.exitCode = result.games.some((x) => x.illegal + x.errors > 0) ? 1 : 0;
