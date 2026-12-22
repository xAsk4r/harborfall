// Hill-climbs the heuristic weights by self-play (lookahead off, so it is fast): 1 candidate vs 3
// Normal, same seeds for candidate and incumbent. Paste the printed weights into src/bots/levels.ts.
import { writeFileSync } from 'node:fs';
import {
  LEVELS,
  createBot,
  createBotFromConfig,
  createBotRng,
  decideSync,
  nextActor,
  type Bot,
  type LevelConfig,
} from '../src/bots';
import { applyAction, createGame, getLegalActions, viewFor } from '../src/engine';

const flag = (n: string, d: string): string => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? (process.argv[i + 1] as string) : d;
};
const MINUTES = Number(flag('minutes', '30'));
const GAMES = Number(flag('games', '120')); // per mode per evaluation
const ONLY = flag('mode', 'both'); // base | expansion | both
const OUT = flag('out', 'tune-best.json');

type Rec = Record<string, unknown>;
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** Paths of every continuous number inside the config. */
function paths(o: Rec, prefix: string[] = []): string[][] {
  const out: string[][] = [];
  for (const [k, v] of Object.entries(o)) {
    if (typeof v === 'number') out.push([...prefix, k]);
    else if (v !== null && typeof v === 'object' && !Array.isArray(v))
      out.push(...paths(v as Rec, [...prefix, k]));
  }
  return out;
}
const get = (o: Rec, p: string[]): number =>
  p.reduce<unknown>((x, k) => (x as Rec)[k], o) as number;
function set(o: Rec, p: string[], v: number): void {
  const parent = p.slice(0, -1).reduce<unknown>((x, k) => (x as Rec)[k], o) as Rec;
  parent[p[p.length - 1] as string] = v;
}

function wins(cfg: LevelConfig, mode: 'base' | 'expansion', seed0: number): number {
  let w = 0;
  for (let g = 0; g < GAMES; g++) {
    const seed = seed0 + g;
    const rot = g % 4;
    let s = createGame(mode === 'expansion' ? { seed, mode } : { seed });
    const bots: Bot[] = [0, 1, 2, 3].map((p) =>
      p === rot ? createBotFromConfig(cfg) : createBot('normal'),
    );
    const rngs = [0, 1, 2, 3].map((p) => createBotRng(seed * 31 + p + 1));
    let last = '';
    let guard = 0;
    while (
      guard++ < 30000 &&
      s.phase !== 'game_over' &&
      s.turnNumber <= (mode === 'expansion' ? 400 : 300)
    ) {
      const who = nextActor(s);
      const legal0 = getLegalActions(s, who);
      if (legal0.length === 0) {
        console.log('STUCK', mode, seed, rot, s.phase, who, last, JSON.stringify(cfg.weights));
        process.exit(2);
      }
      const d = decideSync(
        bots[who] as Bot,
        viewFor(s, who),
        getLegalActions(s, who),
        rngs[who] as ReturnType<typeof createBotRng>,
      );
      last = JSON.stringify(d.action);
      const r = applyAction(s, d.action);
      if (!r.ok) throw new Error('engine rejected a bot action');
      s = r.state;
    }
    if (s.winner === rot) w++;
  }
  return w;
}
const both = (cfg: LevelConfig, seed0: number): number =>
  wins(cfg, 'base', seed0) + wins(cfg, 'expansion', seed0);

let best = clone({
  ...LEVELS.hard,
  lookahead: null,
  ...(process.env.START ? JSON.parse(process.env.START) : {}),
}) as unknown as Rec;
// only the weights are tuned; the structural numbers of the level stay as they are
const keys = paths((best as { weights: Rec }).weights, ['weights']).filter(
  (p) => p[1] !== 'sea' && (ONLY === 'expansion' || p[1] !== 'exp'),
);
let rngState = Number(flag('rs', '12345'));
const rand = (): number => {
  rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
  return rngState / 4294967296;
};
const end = Date.now() + MINUTES * 60_000;
let iter = 0;
let accepted = 0;
while (Date.now() < end) {
  iter++;
  const seed0 = 5000 + (iter % 40) * 1000; // a fresh seed block each round, shared by both sides
  const cand = clone(best);
  for (let i = 0; i < 2; i++) {
    const p = keys[Math.floor(rand() * keys.length)] as string[];
    const v = get(cand, p);
    set(cand, p, v === 0 ? 0.1 * rand() : v * (0.65 + 0.7 * rand()));
  }
  const a = both(best as unknown as LevelConfig, seed0);
  const b = both(cand as unknown as LevelConfig, seed0);
  if (b > a) {
    best = cand;
    accepted++;
    writeFileSync(OUT, JSON.stringify(best, null, 2));
    console.log(`iter ${iter}: ${b} vs ${a} wins (of ${2 * GAMES}) -> accepted (${accepted})`);
  }
}
console.log(`done: ${iter} candidates, ${accepted} accepted`);
