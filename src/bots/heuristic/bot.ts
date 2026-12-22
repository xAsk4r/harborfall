import {
  RESOURCES,
  type Action,
  type Hand,
  type PlayerId,
  type PlayerView,
  type Resource,
  type TradeOffer,
} from '../../engine';
import type { Bot, TradeResponse } from '../types';
import {
  ends,
  isFree,
  nbrs,
  publicVp,
  ratioFor,
  roadDistances,
  robberScore,
  total,
  vertexScore,
  verts,
  zero,
} from './board';
import {
  bestCityVertex,
  makeCtx,
  missing,
  missingCount,
  pickGoal,
  type Ctx,
  type Goal,
} from './goal';
import { expansionMain, expansionPrompt, expansionRoll } from './expansion';
import {
  findBuild,
  freePiece,
  goldPick,
  pirateScore,
  robberStays,
  setupPiece,
  setupValue,
  shipMove,
} from './sea';
import { DEFAULT_WEIGHTS, type Weights } from './weights';

export interface HeuristicOptions {
  readonly weights?: Weights;
  /** Soft per-decision budget in ms: wide scans stop early and use the best found so far. */
  readonly budgetMs?: number;
}

const of = <T extends Action['type']>(
  legal: readonly Action[],
  type: T,
): Extract<Action, { type: T }>[] =>
  legal.filter((a): a is Extract<Action, { type: T }> => a.type === type);

const one = (r: Resource): Hand => ({ ...zero(), [r]: 1 });
const paid = (have: Hand, need: Hand): boolean => RESOURCES.every((r) => have[r] >= need[r]);

/** An offer with commodity cards: take it when the goal and the improvements come out ahead. */
function commodityReply(view: PlayerView, offer: TradeOffer, c: Ctx): TradeResponse {
  const held = view.myCommodities;
  const COMS = ['fabric', 'ingot', 'scroll'] as const;
  if (held === undefined || COMS.some((k) => held[k] < (offer.wantCom?.[k] ?? 0))) return 'reject';
  const hasCity = view.vertices.some((b) => b?.owner === view.viewer && b.kind === 'city');
  const out = COMS.reduce((n, k) => n + (offer.wantCom?.[k] ?? 0), 0);
  // without a city a commodity buys nothing
  const got = hasCity ? COMS.reduce((n, k) => n + (offer.giveCom?.[k] ?? 0), 0) : 0;
  const goal = pickGoal(c);
  let resources = 0;
  if (goal !== null) {
    const after: Hand = { ...view.me.hand };
    for (const r of RESOURCES) after[r] += offer.give[r] - offer.want[r];
    resources = missingCount(goal.cost, view.me.hand) - missingCount(goal.cost, after);
  }
  return resources * 1.5 + got - out > 0 ? 'accept' : 'reject';
}

function maxBy<T>(xs: readonly T[], f: (x: T) => number): T | undefined {
  let best: T | undefined;
  let top = -Infinity;
  for (const x of xs) {
    const v = f(x);
    if (v > top) {
      top = v;
      best = x;
    }
  }
  return best;
}

export function createHeuristicBot(options: HeuristicOptions = {}): Bot {
  const w = options.weights ?? DEFAULT_WEIGHTS;
  const budget = options.budgetMs ?? 30;
  let offerTurn = -1;
  let offers = 0;

  const ctxFor = (view: PlayerView): Ctx => makeCtx(view, w, performance.now() + budget);

  /** Edge whose endpoint is closest (in roads) to `target`. */
  function roadToward(
    view: PlayerView,
    edges: readonly { edge: number }[],
    target: number | null,
  ): number | undefined {
    if (target === null) return edges[0]?.edge;
    const d = roadDistances(view, [target]);
    // an unreachable target scores -Infinity for every edge, so fall back to the first edge
    return (
      maxBy(
        edges,
        (a) => -Math.min(d[ends(view, a.edge)[0]] as number, d[ends(view, a.edge)[1]] as number),
      )?.edge ?? edges[0]?.edge
    );
  }

  function setupRoad(view: PlayerView, legal: readonly Action[], c: Ctx): Action {
    const roads = of(legal, 'place_setup_road');
    const from = view.setup.pendingRoadFrom as number;
    const value = (edge: number): number => {
      const far = ends(view, edge).find((v) => v !== from) as number;
      const spots = nbrs(view, far).filter((v) => v !== from && isFree(view, v));
      return Math.max(-1, ...spots.map((v) => vertexScore(view, v, w, c.mine, c.pips)));
    };
    return maxBy(roads, (a) => value(a.edge)) as Action;
  }

  /** Sea module: the robber or the pirate, whichever hurts the others more. */
  function raider(view: PlayerView, legal: readonly Action[]): Action {
    const stays = robberStays(view, w);
    return maxBy(legal, (a) =>
      a.type === 'move_robber'
        ? robberScore(view, a.hex, w)
        : a.type === 'move_pirate'
          ? pirateScore(view, a.hex, w) - stays
          : -Infinity,
    ) as Action;
  }

  function robberHex(view: PlayerView, legal: readonly Action[]): Action {
    return maxBy(of(legal, 'move_robber'), (a) => robberScore(view, a.hex, w)) as Action;
  }

  /** True if the robber currently sits on one of the viewer's producing hexes. */
  const robbedMe = (view: PlayerView): boolean =>
    verts(view, view.robber).some((v) => view.vertices[v]?.owner === view.viewer) &&
    (view.board.hexes[view.robber]?.token ?? 0) > 0;

  function mainTurn(view: PlayerView, legal: readonly Action[], c: Ctx): Action {
    const me = view.viewer;
    const hand = view.me.hand;
    const end = (of(legal, 'end_turn')[0] ?? legal[0]) as Action;

    // an open offer: settle it before anything else
    if (view.trade !== null) {
      const t = view.trade;
      const deals = of(legal, 'confirm_trade');
      const goal = pickGoal(c);
      const after: Hand = { ...hand };
      for (const r of RESOURCES) after[r] += t.want[r] - t.give[r];
      // its own terms: an acceptance is honoured. Only someone else's counter is weighed again.
      const good =
        !t.countered ||
        (goal !== null && missingCount(goal.cost, after) < missingCount(goal.cost, hand));
      const best = good ? maxBy(deals, (a) => -publicVp(view, a.partner)) : undefined;
      return best ?? of(legal, 'cancel_trade')[0] ?? end;
    }

    if (view.sea !== undefined) {
      const sail = shipMove(c, legal);
      if (sail !== undefined) return sail;
    }
    if (view.exp !== undefined) {
      const x = expansionMain(view, legal, c);
      if (x !== undefined) return x;
    }
    const goal = pickGoal(c);
    const knight = of(legal, 'play_knight')[0];
    if (knight !== undefined) return knight;
    const rb = of(legal, 'play_road_building')[0];
    if (rb !== undefined && goal !== null && (goal.kind === 'road' || goal.kind === 'ship'))
      return rb;

    const need = goal?.cost ?? zero();
    const lack = missing(need, hand);
    const lackCount = goal === null ? 0 : missingCount(need, hand);

    const yop = maxBy(of(legal, 'play_year_of_plenty'), (a) => {
      const h2: Hand = { ...hand };
      a.resources.forEach((r) => h2[r]++);
      return missingCount(need, hand) - missingCount(need, h2);
    });
    if (yop !== undefined && goal !== null && lackCount >= 2 && lackCount <= 3) {
      const h2: Hand = { ...hand };
      yop.resources.forEach((r) => h2[r]++);
      if (missingCount(need, h2) < lackCount) return yop;
    }
    const others = view.others.reduce((n, o) => n + o.handCount, 0);
    if (goal !== null && lackCount > 0 && others >= w.monopolyMinOthers) {
      const r = maxBy([...RESOURCES], (x) => lack[x]) as Resource;
      const mono = of(legal, 'play_monopoly').find((a) => a.resource === r);
      if (lack[r] > 0 && mono !== undefined) return mono;
    }

    if (goal !== null && lackCount === 0) {
      const act = build(view, legal, goal, c);
      if (act !== undefined) return act;
    }

    if (goal !== null && lackCount > 0) {
      const surplus = (r: Resource): number => hand[r] - need[r];
      const wantRes = maxBy(
        RESOURCES.filter((r) => lack[r] > 0),
        (r) => lack[r],
      ) as Resource;
      const offeredRes = maxBy(
        RESOURCES.filter((r) => surplus(r) >= 1),
        surplus,
      );
      if (view.turnNumber !== offerTurn) {
        offerTurn = view.turnNumber;
        offers = 0;
      }
      // only when one card finishes what it is saving for; otherwise it just gets on with the turn
      if (offeredRes !== undefined && lackCount === 1 && offers < w.maxOffersPerTurn) {
        const p = of(legal, 'propose_trade').find(
          (a) => a.give[offeredRes] === 1 && a.want[wantRes] === 1,
        );
        if (p !== undefined) {
          offers++;
          return p;
        }
      }
      const bank = of(legal, 'bank_trade').filter(
        (a) =>
          lack[a.receive] > 0 && lack[a.give] === 0 && surplus(a.give) >= ratioFor(view, a.give),
      );
      const bt = maxBy(bank, (a) => surplus(a.give) * 10 + lack[a.receive]);
      if (bt !== undefined) return bt;
    }

    // holding many cards risks the robber: spend on anything useful
    if (total(hand) >= w.dumpHand) {
      const cities = of(legal, 'build_city');
      const city = bestCityVertex(c);
      const pickedCity = cities.find((a) => a.vertex === city?.v) ?? cities[0];
      if (pickedCity !== undefined) return pickedCity;
      const s = maxBy(of(legal, 'build_settlement'), (a) =>
        vertexScore(view, a.vertex, w, c.mine, c.pips),
      );
      if (s !== undefined) return s;
      const dev = of(legal, 'buy_dev_card')[0];
      if (dev !== undefined) return dev;
      if (view.sea !== undefined) {
        const piece =
          goal?.kind === 'road' || goal?.kind === 'ship' ? findBuild(legal, goal) : undefined;
        if (piece !== undefined) return piece;
      } else {
        const road = roadToward(view, of(legal, 'build_road'), goal?.target ?? null);
        if (road !== undefined && goal?.kind === 'road')
          return { type: 'build_road', player: me, edge: road };
      }
    }
    return end;
  }

  function build(
    view: PlayerView,
    legal: readonly Action[],
    goal: Goal,
    c: Ctx,
  ): Action | undefined {
    switch (goal.kind) {
      case 'city':
        return (
          of(legal, 'build_city').find((a) => a.vertex === goal.target) ??
          of(legal, 'build_city')[0]
        );
      case 'settlement':
        return (
          of(legal, 'build_settlement').find((a) => a.vertex === goal.target) ??
          maxBy(of(legal, 'build_settlement'), (a) =>
            vertexScore(view, a.vertex, w, c.mine, c.pips),
          )
        );
      case 'dev':
        return of(legal, 'buy_dev_card')[0];
      case 'ship':
        return findBuild(legal, goal);
      case 'road': {
        if (view.sea !== undefined) return findBuild(legal, goal);
        const edges = of(legal, 'build_road');
        const edge = roadToward(view, edges, goal.target);
        return edge === undefined ? undefined : { type: 'build_road', player: view.viewer, edge };
      }
    }
  }

  return {
    chooseAction(view, legal) {
      const c = ctxFor(view);
      if (view.exp !== undefined && (view.phase === 'exp_choice' || view.phase === 'discard'))
        return expansionPrompt(view, legal, c) ?? (legal[0] as Action);
      switch (view.phase) {
        case 'setup_forward':
        case 'setup_backward': {
          const spots = of(legal, 'place_setup_settlement');
          if (view.sea !== undefined)
            return spots.length > 0
              ? (maxBy(spots, (a) => setupValue(view, a.vertex, c)) as Action)
              : setupPiece(c, legal);
          if (spots.length > 0)
            return maxBy(spots, (a) => vertexScore(view, a.vertex, w, c.mine, c.pips)) as Action;
          return setupRoad(view, legal, c);
        }
        case 'roll': {
          const fate = view.exp !== undefined ? expansionRoll(view, legal, w) : undefined;
          if (fate !== undefined) return fate;
          const knight = of(legal, 'play_knight')[0];
          if (knight !== undefined && robbedMe(view)) return knight;
          return of(legal, 'roll_dice')[0] as Action;
        }
        case 'move_robber':
          return view.sea !== undefined ? raider(view, legal) : robberHex(view, legal);
        case 'gold': {
          const goal = pickGoal(c);
          return goldPick(c, legal, goal === null ? zero() : missing(goal.cost, view.me.hand));
        }
        case 'road_building': {
          const goal = pickGoal(c);
          if (view.sea !== undefined) return freePiece(c, legal, goal);
          const edge = roadToward(view, of(legal, 'build_road'), goal?.target ?? null);
          return { type: 'build_road', player: view.viewer, edge: edge as number };
        }
        case 'main':
          return mainTurn(view, legal, c);
        default:
          return legal[0] as Action;
      }
    },

    respondToTrade(view, offer: TradeOffer): TradeResponse {
      const hand = view.me.hand;
      const leader =
        view.sea === undefined ? w.tradeLeaderVp : view.sea.target - w.sea.leaderMargin;
      if (!paid(hand, offer.want) || publicVp(view, offer.from) >= leader) return 'reject';
      if (offer.giveCom !== undefined || offer.wantCom !== undefined)
        return commodityReply(view, offer, makeCtx(view, w, performance.now() + budget));
      const goal = pickGoal(makeCtx(view, w, performance.now() + budget));
      if (goal === null) return 'reject';
      const after: Hand = { ...hand };
      for (const r of RESOURCES) after[r] += offer.give[r] - offer.want[r];
      const before = missingCount(goal.cost, hand);
      if (missingCount(goal.cost, after) < before) return 'accept';
      // not what we need: ask for a card we do need instead, same price
      const lack = missing(goal.cost, hand);
      const r = maxBy(
        RESOURCES.filter((x) => lack[x] > 0 && offer.want[x] === 0),
        (x) => lack[x],
      );
      return r === undefined ? 'reject' : { counter: { give: one(r), want: offer.want } };
    },

    chooseDiscard(view, count) {
      const goal = pickGoal(makeCtx(view, w, performance.now() + budget));
      const need = goal?.cost ?? zero();
      const left: Hand = { ...view.me.hand };
      const out = zero();
      for (let i = 0; i < count; i++) {
        const r = maxBy(
          RESOURCES.filter((x) => left[x] > 0),
          (x) => (left[x] - need[x]) * 10 - w.resource[x],
        ) as Resource;
        left[r]--;
        out[r]++;
      }
      return out;
    },

    chooseVictim(view, victims: readonly PlayerId[]) {
      return maxBy(
        victims,
        (p) => publicVp(view, p) * 100 + (view.others.find((o) => o.id === p)?.handCount ?? 0),
      ) as PlayerId;
    },
  };
}
