/** npm run sim:table -- --games 500 --seed 1 : random table games over all 20 kinds of table. */
import { TABLE_SETUPS, playTable, type TableResult, type TableSetup } from './table-play';

const arg = (name: string, def: number): number => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : def;
};
const GAMES = arg('games', 500);
const SEED = arg('seed', 1);
const CAP = arg('cap', 120);

const t0 = Date.now();
const all: { setup: TableSetup; seed: number; r: TableResult }[] = [];
for (let g = 0; g < GAMES; g++) {
  const kind = TABLE_SETUPS[g % TABLE_SETUPS.length] as (typeof TABLE_SETUPS)[number];
  // the usual board for the seats; every fourth round the other size
  const usual = kind.seats > 4;
  const other = Math.floor(g / TABLE_SETUPS.length) % 4 === 3;
  const setup: TableSetup = { ...kind, hexes: usual !== other ? 30 : 19 };
  all.push({ setup, seed: SEED + g, r: playTable(setup, SEED + g, CAP) });
}
const problems = all.filter(({ r }) => r.problem !== null);
const won = all.filter(({ r }) => r.won).length;
console.log(`table games: ${GAMES}, time ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log(`won: ${won}; hit the ${CAP}-turn cap: ${GAMES - won - problems.length}`);
console.log(`steps: ${all.reduce((n, { r }) => n + r.steps, 0)}`);
console.log(`problems (invariant, undo, refused legal action, save): ${problems.length}`);
for (const { setup, seed, r } of problems.slice(0, 10))
  console.log(`  seed ${seed} ${JSON.stringify(setup)}: ${r.problem}`);
const tally: Record<string, number> = {};
for (const { r } of all)
  for (const [k, n] of Object.entries(r.tally)) tally[k] = (tally[k] ?? 0) + n;
console.log(
  'events: ' +
    Object.keys(tally)
      .sort()
      .map((k) => `${k}=${tally[k]}`)
      .join(' '),
);
process.exitCode = problems.length > 0 ? 1 : 0;
