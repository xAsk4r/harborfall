import { RESOURCES, type Hand, type PlayerView, type Resource } from '../../engine';
import {
  boardPips,
  isFree,
  myNetwork,
  production,
  roadDistances,
  total,
  vertexPips,
  vertexScore,
  zero,
} from './board';
import { goldPips, seaGoals } from './sea';
import type { Weights } from './weights';

const h = (o: Partial<Hand>): Hand => ({ ...zero(), ...o });
export const COSTS = {
  road: h({ wood: 1, brick: 1 }),
  settlement: h({ wood: 1, brick: 1, wool: 1, grain: 1 }),
  city: h({ grain: 2, ore: 3 }),
  dev: h({ ore: 1, wool: 1, grain: 1 }),
} as const;

export interface Goal {
  readonly kind: 'city' | 'settlement' | 'dev' | 'road' | 'ship';
  readonly cost: Hand;
  /** Vertex to build on (or to build roads toward); null for dev cards. */
  readonly target: number | null;
  /** Roads still needed to reach `target` (0 when connected). */
  readonly roadsLeft: number;
  /** Sea module: the road or ship to place next. */
  readonly edge?: number;
}

export const missing = (cost: Hand, have: Hand): Hand => {
  const out = zero();
  for (const r of RESOURCES) out[r] = Math.max(0, cost[r] - have[r]);
  return out;
};
export const missingCount = (cost: Hand, have: Hand): number => total(missing(cost, have));

/** Shared per-decision numbers so each is computed once. */
export interface Ctx {
  readonly view: PlayerView;
  readonly w: Weights;
  readonly mine: Hand;
  readonly pips: Hand;
  readonly deadline: number;
}

export function makeCtx(view: PlayerView, w: Weights, deadline: number): Ctx {
  return { view, w, mine: production(view, view.viewer), pips: boardPips(view), deadline };
}

/** Best city target: the own settlement with the most weighted pips. */
export function bestCityVertex(c: Ctx): { v: number; gain: number } | null {
  let best: { v: number; gain: number } | null = null;
  c.view.vertices.forEach((b, v) => {
    if (b === null || b.owner !== c.view.viewer || b.kind !== 'settlement') return;
    const p = vertexPips(c.view, v);
    let gain = RESOURCES.reduce((n, r) => n + p[r] * c.w.resource[r], 0);
    if (c.view.sea !== undefined)
      gain += goldPips(c.view.board, v) * c.w.sea.gold * c.w.resource.grain;
    if (best === null || gain > best.gain) best = { v, gain };
  });
  return best;
}

const picked = new WeakMap<Ctx, Goal | null>();

/** Picks what to save up for this turn: the best expected value after discounting missing cards. */
export function pickGoal(c: Ctx): Goal | null {
  // route planning on the big boards is worth doing only once per decision
  if (c.view.sea === undefined) return chooseGoal(c);
  let goal = picked.get(c);
  if (goal === undefined) picked.set(c, (goal = chooseGoal(c)));
  return goal;
}

function chooseGoal(c: Ctx): Goal | null {
  const { view, w } = c;
  const me = view.me;
  const options: { goal: Goal; value: number }[] = [];

  if (view.sea !== undefined) options.push(...seaGoals(c));
  else if (me.piecesLeft.settlement > 0) {
    const dist = roadDistances(view, myNetwork(view));
    let best: { v: number; val: number; d: number } | null = null;
    for (let v = 0; v < view.vertices.length; v++) {
      if (performance.now() > c.deadline) break;
      const d = dist[v] as number;
      if (!isFree(view, v) || d > w.maxRoadDist) continue;
      const val = vertexScore(view, v, w, c.mine, c.pips) * w.settleScore - d * w.roadDist;
      if (best === null || val > best.val) best = { v, val, d };
    }
    if (best !== null) {
      options.push(
        best.d === 0
          ? {
              goal: { kind: 'settlement', cost: COSTS.settlement, target: best.v, roadsLeft: 0 },
              value: w.goalSettlement + best.val,
            }
          : {
              goal: { kind: 'road', cost: COSTS.road, target: best.v, roadsLeft: best.d },
              value: w.goalRoad + best.val,
            },
      );
    }
  }
  const city = me.piecesLeft.city > 0 ? bestCityVertex(c) : null;
  if (city !== null) {
    options.push({
      goal: { kind: 'city', cost: COSTS.city, target: city.v, roadsLeft: 0 },
      value: w.goalCity + city.gain * w.cityPips,
    });
  }
  if (view.devDeckCount > 0) {
    options.push({
      goal: { kind: 'dev', cost: COSTS.dev, target: null, roadsLeft: 0 },
      value: w.goalDev,
    });
  }
  let pick: Goal | null = null;
  let top = -Infinity;
  for (const o of options) {
    const v = o.value / (1 + w.shortfall * missingCount(o.goal.cost, me.hand));
    if (v > top) {
      top = v;
      pick = o.goal;
    }
  }
  return pick;
}

export type { Resource };
