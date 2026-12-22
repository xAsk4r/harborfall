import { createHeuristicBot } from './heuristic/bot';
import { DEFAULT_EVAL } from './lookahead/evaluate';
import { createLookaheadBot, withBlunders, type LookaheadConfig } from './lookahead/lookahead';
import { DEFAULT_WEIGHTS, type Weights } from './heuristic/weights';
import type { Bot } from './types';

export const DIFFICULTIES = ['easy', 'normal', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** Everything that makes one level different. Tuning a level means editing this data only. */
export interface LevelConfig {
  readonly weights: Weights;
  /** Chance per decision of a random legal action that is not the worst one (0 = never). */
  readonly blunderRate: number;
  /** False: the bot never starts a trade offer (it still answers offers). */
  readonly proposeTrades: boolean;
  /** Present for Hard only: 1-ply lookahead over the best candidates. */
  readonly lookahead: LookaheadConfig | null;
}

export const BLUNDER_RATE = 0.25;
export const TOP_K = 5;
export const SAMPLES = 16;

export const LEVELS: Readonly<Record<Difficulty, LevelConfig>> = {
  easy: {
    weights: { ...DEFAULT_WEIGHTS, maxOffersPerTurn: 0 },
    blunderRate: BLUNDER_RATE,
    proposeTrades: false,
    lookahead: null,
  },
  normal: { weights: DEFAULT_WEIGHTS, blunderRate: 0, proposeTrades: true, lookahead: null },
  hard: {
    // seafaring with expansion: hard chases an island bonus less eagerly than normal
    weights: {
      ...DEFAULT_WEIGHTS,
      sea: { ...DEFAULT_WEIGHTS.sea, islandExp: 4, firstIslandExp: 8 },
    },
    blunderRate: 0,
    proposeTrades: true,
    lookahead: {
      topK: TOP_K,
      samples: SAMPLES,
      eval: DEFAULT_EVAL,
      prior: 4,
      maxCandidates: 60,
    },
  },
};

export const isDifficulty = (x: unknown): x is Difficulty =>
  typeof x === 'string' && (DIFFICULTIES as readonly string[]).includes(x);

export const createBot = (level: Difficulty): Bot => createBotFromConfig(LEVELS[level]);

/** Builds a bot from a config object (also used by the tuning script on candidate configs). */
export function createBotFromConfig(cfg: LevelConfig): Bot {
  const base = createHeuristicBot({ weights: cfg.weights });
  if (cfg.lookahead !== null) return createLookaheadBot(base, cfg.lookahead);
  return cfg.blunderRate > 0 ? withBlunders(base, cfg.blunderRate, DEFAULT_EVAL) : base;
}
