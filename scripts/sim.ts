import { createRandomBot } from '../src/bots';
import {
  applyAction,
  checkInvariants,
  createGame,
  getLegalActions,
  viewFor,
  type Action,
  type GameState,
  type PlayerId,
} from '../src/engine';

const arg = (name: string, def: number): number => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : def;
};
const GAMES = arg('games', 1000);
const SEED = arg('seed', 1);
const TURN_CAP = arg('cap', 500);
/** How often each rule fired across all games: shows the simulation exercises the rules. */
const tally: Record<string, number> = {};

/** Who must act: discarding players first, then unanswered trade responders, else the active player. */
function actor(s: GameState): PlayerId {
  if (s.phase === 'discard') return s.discardsOwed.findIndex((n) => n > 0) as PlayerId;
  if (s.phase === 'main' && s.trade !== null) {
    const t = s.trade;
    const i = t.responses.findIndex((r, p) => p !== s.current && r === null);
    if (i >= 0) return i as PlayerId;
  }
  return s.current;
}

interface Result {
  seed: number;
  turns: number;
  capped: boolean;
  actions: number;
  winner: number | null;
  problem: string | null;
}

function playGame(seed: number): Result {
  let s = createGame({ seed });
  const bots = [0, 1, 2, 3].map((p) => createRandomBot(seed * 31 + p + 1));
  let actions = 0;
  const fin = (capped: boolean, problem: string | null = null): Result => ({
    seed,
    turns: s.turnNumber,
    capped,
    actions,
    winner: s.winner,
    problem,
  });
  try {
    while (s.phase !== 'game_over') {
      if (s.turnNumber > TURN_CAP) return fin(true);
      const who = actor(s);
      const legal = getLegalActions(s, who);
      const action: Action = (bots[who] as ReturnType<typeof createRandomBot>).choose(
        viewFor(s, who),
        legal,
      );
      const r = applyAction(s, action);
      if (!r.ok)
        return fin(
          false,
          `action #${actions} ${JSON.stringify(action)} rejected: ${r.error.code} ${r.error.message}`,
        );
      s = r.state;
      for (const e of r.events) {
        const key = e.type === 'built' ? `built_${e.piece}` : e.type;
        tally[key] = (tally[key] ?? 0) + 1;
      }
      actions++;
      const bad = checkInvariants(s);
      if (bad.length > 0)
        return fin(false, `action #${actions} (${action.type}) invariant: ${bad.join('; ')}`);
    }
  } catch (e) {
    return fin(false, `action #${actions} crash: ${e instanceof Error ? e.stack : String(e)}`);
  }
  return fin(false);
}

const t0 = Date.now();
const results: Result[] = [];
for (let g = 0; g < GAMES; g++) results.push(playGame(SEED + g));
const done = results.filter((r) => !r.capped && r.problem === null);
const capped = results.filter((r) => r.capped);
const problems = results.filter((r) => r.problem !== null);
const avg = (xs: Result[], k: 'turns' | 'actions') =>
  xs.length ? xs.reduce((n, r) => n + r[k], 0) / xs.length : 0;
console.log(
  `games: ${GAMES} (seeds ${SEED}..${SEED + GAMES - 1}), time ${((Date.now() - t0) / 1000).toFixed(1)}s`,
);
console.log(`completed (a player won): ${done.length}`);
console.log(
  `hit ${TURN_CAP}-turn cap: ${capped.length} (${((capped.length / GAMES) * 100).toFixed(1)}%)`,
);
console.log(
  `average turns (completed): ${avg(done, 'turns').toFixed(1)}; average actions per game: ${avg(results, 'actions').toFixed(0)}`,
);
console.log(`invariant violations / crashes / rejected actions: ${problems.length}`);
for (const p of problems.slice(0, 10)) console.log(`  seed ${p.seed}: ${p.problem}`);
const rules = [
  'built_road',
  'built_settlement',
  'built_city',
  'bank_traded',
  'dev_card_bought',
  'dev_card_played',
  'trade_completed',
  'longest_road_changed',
  'largest_army_changed',
  'robber_moved',
  'card_stolen',
  'player_discarded',
  'production_blocked',
  'bank_partial_payout',
  'monopoly_taken',
  'resources_gained',
];
console.log('rule coverage (event counts): ' + rules.map((k) => `${k}=${tally[k] ?? 0}`).join(' '));
process.exitCode = problems.length > 0 ? 1 : 0;
