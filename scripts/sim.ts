import {
  type Bot,
  type BotRng,
  createBotRng,
  createRandomBot,
  decideSync,
  nextActor,
} from '../src/bots';
import {
  applyAction,
  checkInvariants,
  createGame,
  getLegalActions,
  hashState,
  viewFor,
  BOONS,
  MAP_IDS,
  type Action,
} from '../src/engine';

const arg = (name: string, def: number): number => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : def;
};
const GAMES = arg('games', 1000);
const SEED = arg('seed', 1);
const modeIdx = process.argv.indexOf('--mode');
const MODE = modeIdx >= 0 && process.argv[modeIdx + 1] === 'expansion' ? 'expansion' : 'base';
const mapIdx = process.argv.indexOf('--map');
const MAP = mapIdx >= 0 ? process.argv[mapIdx + 1] : undefined;
if (MAP !== undefined && !MAP_IDS.includes(MAP)) throw new Error(`unknown map ${MAP}`);
const TURN_CAP = arg('cap', MAP !== undefined ? 800 : MODE === 'expansion' ? 600 : 500);
let digest = 0;
/** How often each rule fired across all games: shows the simulation exercises the rules. */
const tally: Record<string, number> = {};

interface Result {
  seed: number;
  turns: number;
  capped: boolean;
  actions: number;
  winner: number | null;
  problem: string | null;
}

/** Order-sensitive fold of final-state hashes: equal digests mean identical games. */
function foldHash(acc: number, h: string): number {
  let x = acc;
  for (let i = 0; i < h.length; i++) x = (Math.imul(x, 31) + h.charCodeAt(i)) | 0;
  return x;
}

function playGame(seed: number): Result {
  let s = createGame({ seed, mode: MODE, ...(MAP !== undefined ? { map: MAP } : {}) });
  const bots = [0, 1, 2, 3].map(() => createRandomBot());
  const rngs = [0, 1, 2, 3].map((p) => createBotRng(seed * 31 + p + 1));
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
      if (s.turnNumber > TURN_CAP) {
        digest = foldHash(digest, hashState(s));
        return fin(true);
      }
      const who = nextActor(s);
      const legal = getLegalActions(s, who);
      const action: Action = decideSync(
        bots[who] as Bot,
        viewFor(s, who),
        legal,
        rngs[who] as BotRng,
      ).action;
      const r = applyAction(s, action);
      if (!r.ok)
        return fin(
          false,
          `action #${actions} ${JSON.stringify(action)} rejected: ${r.error.code} ${r.error.message}`,
        );
      s = r.state;
      for (const e of r.events) {
        const key =
          e.type === 'built'
            ? `built_${e.piece}`
            : e.type === 'boon_played'
              ? `play:${e.card}`
              : e.type;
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
  digest = foldHash(digest, hashState(s));
  return fin(false);
}

const EXPANSION_RULES = [
  'omen_rolled',
  'raiders_advanced',
  'raiders_attack',
  'guardian_awarded',
  'city_pillaged',
  'commodities_produced',
  'improved',
  'knight_built',
  'knight_activated',
  'knight_promoted',
  'knight_moved',
  'knight_displaced',
  'knight_relocated',
  'rampart_built',
  'exchanged',
  'academy_resource',
  'robber_moved',
  'built_city',
  'boon_drawn',
  'boon_revealed',
  'boon_discarded',
  'boon_taken',
  'cards_given',
  'cards_claimed',
  'caravan_placed',
  'capital_claimed',
  'tokens_swapped',
  'road_removed',
  ...BOONS.filter((b) => b.vp === 0).map((b) => `play:${b.id}`),
];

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
console.log(`mode: ${MODE}; map: ${MAP ?? 'none'}; state digest: ${(digest >>> 0).toString(16)}`);
console.log(`completed (a player won): ${done.length}`);
console.log(
  `hit ${TURN_CAP}-turn cap: ${capped.length} (${((capped.length / GAMES) * 100).toFixed(1)}%)`,
);
console.log(
  `average turns (completed): ${avg(done, 'turns').toFixed(1)}; average actions per game: ${avg(results, 'actions').toFixed(0)}`,
);
console.log(`invariant violations / crashes / rejected actions: ${problems.length}`);
for (const p of problems.slice(0, 10)) console.log(`  seed ${p.seed}: ${p.problem}`);
const rules =
  MODE === 'expansion'
    ? EXPANSION_RULES
    : [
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
if (MAP !== undefined)
  rules.push(
    'ship_built',
    'ship_moved',
    'pirate_moved',
    'hex_revealed',
    'gold_picked',
    'island_bonus',
  );
console.log('rule coverage (event counts): ' + rules.map((k) => `${k}=${tally[k] ?? 0}`).join(' '));
process.exitCode = problems.length > 0 ? 1 : 0;
