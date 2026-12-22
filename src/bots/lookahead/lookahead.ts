import { applyAction, canonicalJson, type Action, type PlayerView } from '../../engine';
import type { Bot, BotRng } from '../types';
import { determinize } from './determinize';
import { evaluate, type EvalWeights } from './evaluate';

export interface LookaheadConfig {
  /** Candidates that get the full sampled evaluation. */
  readonly topK: number;
  /** Sampled opponent hands per candidate. */
  readonly samples: number;
  readonly eval: EvalWeights;
  /** Score bonus for the Normal bot's own choice: Hard deviates only for a clear gain. */
  readonly prior: number;
  /** Legal actions beyond this many are cut (random subset) before the cheap first pass. */
  readonly maxCandidates: number;
}

/** Trade traffic is answered by the base logic: its value is not visible in one ply. */
const SKIP = new Set([
  'propose_trade',
  'accept_trade',
  'reject_trade',
  'counter_trade',
  'confirm_trade',
  'cancel_trade',
]);
const PHASES = new Set([
  'main',
  'move_robber',
  'exp_choice',
  'discard',
  'setup_forward',
  'setup_backward',
]);

const same = (a: Action, b: Action): boolean => canonicalJson(a) === canonicalJson(b);

/** Actions worth scoring, or [] when the situation is left to the base logic. */
function candidates(
  view: PlayerView,
  legal: readonly Action[],
  max: number,
  rng: BotRng,
): Action[] {
  if (!PHASES.has(view.phase) || (view.phase === 'main' && view.trade !== null)) return [];
  // ship moves are many and one ply cannot rank them: only the base bot's choice is considered
  const all = legal.filter((a) => !SKIP.has(a.type) && a.type !== 'move_ship');
  if (all.length <= max) return all;
  const pool = [...all];
  const out: Action[] = [];
  while (out.length < max) out.push(pool.splice(rng.int(pool.length), 1)[0] as Action);
  return out;
}

function scoreWith(
  state: Parameters<typeof applyAction>[0],
  a: Action,
  me: PlayerView['viewer'],
  e: EvalWeights,
): number {
  const r = applyAction(state, a);
  return r.ok ? evaluate(r.state, me, e) : -Infinity;
}

/** Hard: a 1-ply lookahead over the best few candidates, averaged over sampled opponent hands. */
export function createLookaheadBot(base: Bot, cfg: LookaheadConfig): Bot {
  return {
    ...base,
    chooseAction(view, legal, rng) {
      const normal = base.chooseAction(view, legal, rng);
      if (view.sea !== undefined && view.phase.startsWith('setup')) {
        const ahead = view.exp === undefined ? cfg.eval.sea.setup : cfg.eval.sea.setupExpansion;
        if (ahead === 0) return normal;
      }
      const cands = candidates(view, legal, cfg.maxCandidates, rng);
      if (cands.length < 2) return normal;
      if (!cands.some((a) => same(a, normal)) && legal.some((a) => same(a, normal)))
        cands.push(normal);
      const states = Array.from({ length: cfg.samples }, () => determinize(view, rng));
      const first = states[0] as (typeof states)[number];
      const ranked = cands
        .map((a) => ({ a, v: scoreWith(first, a, view.viewer, cfg.eval) }))
        .sort((x, y) => y.v - x.v);
      const top = ranked.slice(0, cfg.topK).map((r) => r.a);
      if (!top.some((a) => same(a, normal)) && cands.some((a) => same(a, normal))) top.push(normal);
      const prior = view.sea === undefined ? cfg.prior : cfg.eval.sea.prior;
      let pick = normal;
      let bestV = -Infinity;
      for (const a of top) {
        let sum = 0;
        for (const st of states) sum += scoreWith(st, a, view.viewer, cfg.eval);
        const v = sum / states.length + (same(a, normal) ? prior : 0);
        if (v > bestV) {
          bestV = v;
          pick = a;
        }
      }
      return pick;
    },
  };
}

/** Easy: now and then a random legal action that is not the worst of the options. */
export function withBlunders(base: Bot, rate: number, e: EvalWeights): Bot {
  return {
    ...base,
    chooseAction(view, legal, rng) {
      const normal = base.chooseAction(view, legal, rng);
      if (rate <= 0 || rng.int(1000) >= rate * 1000) return normal;
      const cands = candidates(view, legal, 40, rng);
      if (cands.length < 3) return normal;
      const state = determinize(view, rng);
      const scored = cands
        .map((a) => ({ a, v: scoreWith(state, a, view.viewer, e) }))
        .sort((x, y) => y.v - x.v);
      scored.pop(); // never the worst
      return (scored[rng.int(scored.length)] as { a: Action }).a;
    },
  };
}
