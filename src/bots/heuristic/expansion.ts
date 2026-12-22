import {
  RESOURCES,
  TERRAIN_RESOURCE,
  topologyFor,
  TRACKS,
  type Action,
  type BoonId,
  type Card,
  type Commodity,
  type Hand,
  type PlayerId,
  type PlayerView,
  type Resource,
  type Track,
} from '../../engine';
import { PIPS, publicVp, robberScore, verts, vertexPips, vertexScore, zero } from './board';
import { missing, pickGoal, type Ctx } from './goal';
import { pirateScore } from './sea';
import type { Weights } from './weights';

type Of<T extends Action['type']> = Extract<Action, { type: T }>;
type Play = Of<'play_boon'>;

const of = <T extends Action['type']>(legal: readonly Action[], type: T): Of<T>[] =>
  legal.filter((a): a is Of<T> => a.type === type);

function best<T>(xs: readonly T[], f: (x: T) => number): { x: T; v: number } | undefined {
  let out: { x: T; v: number } | undefined;
  for (const x of xs) {
    const v = f(x);
    if (out === undefined || v > out.v) out = { x, v };
  }
  return out;
}

const TRACK_COM: Record<Track, Commodity> = {
  commerce: 'fabric',
  council: 'ingot',
  academy: 'scroll',
};
const COM_TERRAIN: Record<Commodity, string> = {
  fabric: 'pasture',
  ingot: 'mountains',
  scroll: 'forest',
};

const rolls = (view: PlayerView): number => {
  const x = view.exp;
  return x === undefined ? 0 : x.raiders;
};
const cityCount = (view: PlayerView): number =>
  view.vertices.filter((b) => b !== null && b.kind === 'city').length;
const myLevel = (view: PlayerView, t: Track): number =>
  view.exp?.improvements[view.viewer]?.[t] ?? 0;
const commodity = (view: PlayerView, c: Commodity): number => view.myCommodities?.[c] ?? 0;

/** Pips of the track's commodity the viewer's cities (and settlements, discounted) produce. */
function commodityPips(view: PlayerView, t: Track): number {
  let n = 0;
  view.vertices.forEach((b, v) => {
    if (b === null || b.owner !== view.viewer) return;
    for (const h of topologyFor(view.board).vertexHexes[v] as readonly number[]) {
      const hex = view.board.hexes[h];
      if (hex?.terrain === COM_TERRAIN[TRACK_COM[t]])
        n += (PIPS[hex.token ?? 0] ?? 0) * (b.kind === 'city' ? 1 : 0.4);
    }
  });
  return n;
}

/** Who holds the capital of a track, and at what level. */
function capitalHolder(view: PlayerView, t: Track): PlayerId | null {
  const v = view.exp?.metropolis[t] ?? null;
  return v === null ? null : (view.vertices[v]?.owner ?? null);
}

/** How attractive raising a track is (higher is better). */
function trackScore(view: PlayerView, t: Track, w: Weights): number {
  const x = view.exp;
  if (x === undefined) return 0;
  const lv = myLevel(view, t);
  let s = lv * 2 + commodityPips(view, t) * w.exp.trackPips;
  const holder = capitalHolder(view, t);
  if (holder === view.viewer) return s + 1;
  const hl = holder === null ? 0 : (x.improvements[holder]?.[t] ?? 0);
  if (lv + 1 === 4 && holder === null) s += w.exp.trackRace;
  else if (lv + 1 === 5 && holder !== null && hl < 5) s += w.exp.trackRace;
  else if (lv + 1 >= 4) s -= w.exp.trackDead; // cannot win the capital: pointless
  return s;
}

const knightsOf = (view: PlayerView, p: PlayerId) =>
  (view.exp?.knights ?? []).filter((k) => k.owner === p);

/** Total strength of all active knights: the defence that decides the next attack. */
const defence = (view: PlayerView): number =>
  (view.exp?.knights ?? []).reduce((n, k) => n + (k.active ? k.level : 0), 0);

const danger = (view: PlayerView, w: Weights): boolean => rolls(view) >= w.exp.activateAt;

/** Strength of knights the bot wants to own (active or not). */
function knightTarget(view: PlayerView, w: Weights): number {
  return Math.max(2, Math.ceil(cityCount(view) / w.exp.knightDiv));
}

/** Value of one card to the viewer, given what the current goal still lacks. */
function cardValue(view: PlayerView, c: Card, w: Weights, lack: Hand): number {
  if (c === 'fabric' || c === 'ingot' || c === 'scroll') {
    const t = TRACKS.find((x) => TRACK_COM[x] === c) as Track;
    return (
      0.6 + 0.15 * trackScore(view, t, w) + (commodity(view, c) >= myLevel(view, t) + 1 ? 0.5 : 0)
    );
  }
  return w.resource[c] * (lack[c] > 0 ? 2 : 1);
}

// ---------- progress cards ----------

function robberTargetScore(view: PlayerView, hex: number, w: Weights): number {
  return robberScore(view, hex, w);
}

/** Production value of the viewer minus a share of the opponents', for a swap of two tokens. */
function swapGain(view: PlayerView, h1: number, h2: number, w: Weights): number {
  const t1 = view.board.hexes[h1]?.token ?? 0;
  const t2 = view.board.hexes[h2]?.token ?? 0;
  const gainAt = (h: number, from: number, to: number): number => {
    const res = TERRAIN_RESOURCE[view.board.hexes[h]?.terrain ?? 'desert'];
    if (res === null) return 0;
    let g = 0;
    for (const v of verts(view, h)) {
      const b = view.vertices[v];
      if (b === null || b === undefined) continue;
      const d =
        ((PIPS[to] ?? 0) - (PIPS[from] ?? 0)) * (b.kind === 'city' ? 2 : 1) * w.resource[res];
      g += b.owner === view.viewer ? d : -0.5 * d;
    }
    return g;
  };
  return gainAt(h1, t1, t2) + gainAt(h2, t2, t1);
}

const sumOthers = (view: PlayerView, f: (o: PlayerView['others'][number]) => number): number =>
  view.others.reduce((n, o) => n + f(o), 0);

/** What playing this card is worth right now; 0 means "hold it". */
function boonValue(view: PlayerView, c: Ctx, a: Play, lack: Hand): number {
  const { w } = c;
  const me = view.viewer;
  const mineVp = publicVp(view, me);
  const hand = view.me.hand;
  switch (a.card) {
    case 'scaffold': {
      const x = view.exp;
      if (x === undefined) return 0;
      return TRACKS.some((t) => {
        const need = myLevel(view, t) + 1;
        const have = commodity(view, TRACK_COM[t]);
        return have < need && have >= need - 1 && myLevel(view, t) < 5;
      })
        ? 6
        : 0;
    }
    case 'mason_guild':
      return 2.5 + (hand.brick >= 2 ? 0 : 0);
    case 'star_chart':
      return swapGain(view, a.hexes[0], a.hexes[1], w);
    case 'canal_works':
    case 'deep_shaft':
      return 4;
    case 'healers_hall':
      return 7;
    case 'paved_way': {
      const g = pickGoal(c);
      return g !== null && (g.kind === 'road' || g.kind === 'ship' || g.roadsLeft > 0) ? 4 : 1.5;
    }
    case 'forge_master':
      return 3 * a.vertices.length + (danger(view, w) ? 2 : 0);
    case 'dock_levy': {
      // offer only what the current goal does not lack, and not more than we hold of each
      const spare = (r: Resource) => lack[r] === 0 && hand[r] > 0;
      const used: Hand = zero();
      let ok = 0;
      for (const r of a.offers) {
        if (spare(r) && used[r] < hand[r]) {
          used[r]++;
          ok++;
        }
      }
      return ok === a.offers.length ? 3 : 0;
    }
    case 'grand_broker': {
      const o = view.others.find((x) => x.id === a.target);
      return o !== undefined && o.handCount >= 2 ? 5 : 2.5;
    }
    case 'caravan': {
      const owner = view.exp?.caravan?.owner;
      if (owner === me) return 0;
      const hex = view.board.hexes[a.hex];
      const res = hex ? TERRAIN_RESOURCE[hex.terrain] : null;
      if (res === null) return 0;
      const pips = vertexPipsAtHex(view, a.hex);
      return (owner === undefined ? 5 : 6) + 0.2 * pips;
    }
    case 'trade_winds': {
      // worth it for the card held most of, when something is still missing
      const spare = (RESOURCES as readonly string[]).includes(a.kind)
        ? hand[a.kind as Resource] - lack[a.kind as Resource]
        : commodity(view, a.kind as Commodity);
      return spare >= 2 && RESOURCES.some((r) => lack[r] > 0) ? 3 + 0.1 * spare : 0;
    }
    case 'harvest_claim': {
      const opp = sumOthers(view, (o) => o.handCount);
      return opp >= 6 ? 3 + 1.5 * (lack[a.resource] > 0 ? 1 : 0) + 0.1 * opp : 0;
    }
    case 'guild_claim': {
      const opp = sumOthers(view, (o) => o.handCount);
      const t = TRACKS.find((x) => TRACK_COM[x] === a.commodity) as Track;
      return opp >= 6 ? 2 + 0.2 * trackScore(view, t, w) : 0;
    }
    case 'tax_collector':
      return Math.max(
        0,
        (view.board.hexes[a.hex]?.terrain === 'sea'
          ? pirateScore(view, a.hex, w)
          : robberTargetScore(view, a.hex, w)) * 0.4,
      );
    case 'turncoat': {
      const ks = knightsOf(view, a.target);
      return ks.length === 0
        ? 0
        : 1.5 * Math.max(...ks.map((k) => k.level)) + (ks.some((k) => k.active) ? 1 : 0);
    }
    case 'envoy': {
      const owner = view.edges[a.edge];
      return owner !== null && owner !== me && view.awards.longestRoad === owner ? 3.5 : 0;
    }
    case 'palace_plot': {
      const k = (view.exp?.knights ?? []).find((x) => x.vertex === a.vertex);
      return k === undefined ? 0 : k.level * (k.active ? 1.8 : 0.8);
    }
    case 'agitator': {
      const hit = sumOthers(view, (o) =>
        publicVp(view, o.id) >= mineVp ? Math.floor(o.handCount / 2) : 0,
      );
      return hit * 0.6;
    }
    case 'informant': {
      const o = view.exp?.boonCounts[a.target] ?? 0;
      return o >= 1 ? 3 : 0;
    }
    case 'rally': {
      const idle = knightsOf(view, me)
        .filter((k) => !k.active)
        .reduce((n, k) => n + k.level, 0);
      return danger(view, w) ? idle * 1.5 : idle * 0.2;
    }
    case 'royal_feast': {
      const rich = view.others.filter(
        (o) => publicVp(view, o.id) > mineVp && o.handCount >= 2,
      ).length;
      return rich * 2.5;
    }
    case 'fate_weaver':
      return 0; // decided by `fate`
  }
}

/** Sum of pips (weighted by resource) of the hex under the viewer's own pieces. */
function vertexPipsAtHex(view: PlayerView, hex: number): number {
  const tok = view.board.hexes[hex]?.token ?? 0;
  let n = 0;
  for (const v of verts(view, hex)) {
    const b = view.vertices[v];
    if (b?.owner === view.viewer) n += (PIPS[tok] ?? 0) * (b.kind === 'city' ? 2 : 1);
  }
  return n;
}

/** Fate Weaver: the best dice for the viewer if they beat an average roll by `fateMin`. */
function fate(view: PlayerView, legal: readonly Action[], w: Weights): Action | undefined {
  const plays = of(legal, 'play_boon').filter(
    (a): a is Play & { card: 'fate_weaver'; dice: readonly [number, number] } =>
      a.card === 'fate_weaver',
  );
  if (plays.length === 0) return undefined;
  const value = (total: number): number => {
    if (total === 7) return -2;
    let g = 0;
    view.board.hexes.forEach((hex, h) => {
      if (hex.token !== total || h === view.robber) return;
      const res = TERRAIN_RESOURCE[hex.terrain];
      if (res === null) return;
      for (const v of verts(view, h)) {
        const b = view.vertices[v];
        if (b === null || b === undefined) continue;
        const d = w.resource[res] * (b.kind === 'city' ? 2 : 1);
        g += b.owner === view.viewer ? d : -0.5 * d;
      }
    });
    return g;
  };
  let mean = 0;
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) mean += value(a + b) / 36;
  const top = best(plays, (a) => value(a.dice[0] + a.dice[1]));
  return top !== undefined && top.v - mean >= w.exp.fateMin ? top.x : undefined;
}

// ---------- main phase ----------

/** One expansion action for the main phase, or undefined to fall back to the base plan. */
export function expansionMain(
  view: PlayerView,
  legal: readonly Action[],
  c: Ctx,
): Action | undefined {
  const { w } = c;
  const me = view.viewer;
  const hand = view.me.hand;
  const goal = pickGoal(c);
  const lack = goal === null ? zero() : missing(goal.cost, hand);
  const boons = view.myBoons ?? [];
  const over = boons.length > 4;

  // progress cards: play the most valuable one that clears the bar (over the limit: any)
  const plays = of(legal, 'play_boon');
  const top = best(plays, (a) => boonValue(view, c, a, lack));
  if (top !== undefined && (top.v >= w.exp.playMin || (over && top.v > 0))) return top.x;

  // improvements cost commodities only, so they never compete with building
  const imp = best(of(legal, 'improve'), (a) => trackScore(view, a.track, w));
  if (imp !== undefined) return imp.x;

  const d = danger(view, w);
  // defence: activate in time, then promote / build up to the wanted strength
  if (d) {
    const act = best(
      of(legal, 'activate_knight'),
      (a) => knightsOf(view, me).find((k) => k.vertex === a.vertex)?.level ?? 0,
    );
    if (act !== undefined) return act.x;
  }
  const mine = knightsOf(view, me).reduce((n, k) => n + k.level, 0);
  const wantKnights =
    mine < knightTarget(view, w) || (rolls(view) >= 3 && defence(view) < cityCount(view));
  if (wantKnights) {
    const pro = best(
      of(legal, 'promote_knight'),
      (a) =>
        (knightsOf(view, me).find((k) => k.vertex === a.vertex)?.active ? 10 : 0) -
        (knightsOf(view, me).find((k) => k.vertex === a.vertex)?.level ?? 0),
    );
    if (pro !== undefined) return pro.x;
    const bk = best(of(legal, 'build_knight'), (a) => knightSpot(view, a.vertex, c));
    if (bk !== undefined) return bk.x;
  }

  // the robber sits on one of our hexes and a knight can chase it away
  const onMine = verts(view, view.robber).some((v) => view.vertices[v]?.owner === me);
  if (onMine) {
    const chase = best(of(legal, 'chase_robber'), (a) => robberScore(view, a.hex, w));
    if (chase !== undefined && chase.v > 0) return chase.x;
  }

  // the pirate sits on our ships and a knight can send it elsewhere
  if (view.sea !== undefined && pirateScore(view, view.sea.pirate, w) < 0) {
    const chase = best(of(legal, 'chase_pirate'), (a) => pirateScore(view, a.hex, w));
    if (chase !== undefined && chase.v >= 0) return chase.x;
  }

  // a rampart protects a big hand from a 7
  const cards =
    Object.values(hand).reduce((n, x) => n + x, 0) +
    (view.myCommodities ? Object.values(view.myCommodities).reduce((n, x) => n + x, 0) : 0);
  if (cards >= w.exp.rampartHand && lack.brick === 0) {
    const r = of(legal, 'build_rampart')[0];
    if (r !== undefined && (goal === null || goal.cost.brick === 0)) return r;
  }

  // too many commodities: turn the surplus into what the goal lacks
  const need = RESOURCES.filter((r) => lack[r] > 0);
  if (need.length > 0) {
    const ex = best(
      of(legal, 'exchange').filter((a) => isCom(a.give) && need.includes(a.receive as Resource)),
      (a) => commodity(view, a.give as Commodity),
    );
    if (ex !== undefined && ex.v > w.exp.exchangeKeep) return ex.x;
  }
  // over the progress-card limit with nothing worth playing: shed the least useful card
  if (over) return best(of(legal, 'discard_boon'), (a) => -boonKeep(w, a.card))?.x;
  return undefined;
}

/** Where a new knight stands: next to the best free spot (it blocks it for others) and the robber. */
function knightSpot(view: PlayerView, v: number, c: Ctx): number {
  const free = view.vertices[v] === null;
  const spot = vertexScore(view, v, c.w, c.mine, c.pips);
  const robberNear = verts(view, view.robber).includes(v) ? 2 : 0;
  return (free ? spot : 0) * 0.3 + robberNear;
}

// ---------- other phases ----------

/** Roll phase: maybe play Fate Weaver, else the base plan rolls. */
export function expansionRoll(
  view: PlayerView,
  legal: readonly Action[],
  w: Weights,
): Action | undefined {
  return fate(view, legal, w);
}

/** The cheapest hand to give up: minimise the value of the cards in a `discard` / `give_cards`. */
function cheapest<A extends Action & { cards: Hand; commodities?: Record<Commodity, number> }>(
  actions: readonly A[],
  view: PlayerView,
  w: Weights,
  lack: Hand,
  sign: 1 | -1,
): A | undefined {
  return best(actions, (a) => {
    let v = 0;
    for (const r of RESOURCES) v += a.cards[r] * cardValue(view, r, w, lack);
    for (const k of ['fabric', 'ingot', 'scroll'] as const)
      v += (a.commodities?.[k] ?? 0) * cardValue(view, k, w, lack);
    return -sign * v;
  })?.x;
}

const isCom = (c: Card): c is Commodity => c === 'fabric' || c === 'ingot' || c === 'scroll';
const boonKeep = (w: Weights, id: BoonId): number => w.exp.boon[id];

/** Answers for every prompt and non-main phase in expansion mode; undefined falls back to legal[0]. */
export function expansionPrompt(
  view: PlayerView,
  legal: readonly Action[],
  c: Ctx,
): Action | undefined {
  const { w } = c;
  const goal = pickGoal(c);
  const lack = goal === null ? zero() : missing(goal.cost, view.me.hand);
  const first = legal[0];
  if (first === undefined) return undefined;
  switch (first.type) {
    case 'discard':
      return cheapest(of(legal, 'discard'), view, w, lack, 1);
    case 'give_cards':
      return cheapest(of(legal, 'give_cards'), view, w, lack, 1);
    case 'take_cards':
      return cheapest(of(legal, 'take_cards'), view, w, lack, -1);
    case 'take_boon':
      return best(of(legal, 'take_boon'), (a) => boonKeep(w, a.card))?.x;
    case 'discard_boon':
      return best(of(legal, 'discard_boon'), (a) => -boonKeep(w, a.card))?.x;
    case 'draw_boon':
      return best(of(legal, 'draw_boon'), (a) => -w.exp.deckOrder.indexOf(a.track))?.x;
    case 'pillage_city':
      // give up the weakest city
      return best(of(legal, 'pillage_city'), (a) => -cityWorth(view, a.vertex, w))?.x;
    case 'place_capital':
      return best(of(legal, 'place_capital'), (a) => cityWorth(view, a.vertex, w))?.x;
    case 'surrender_knight':
      return best(
        of(legal, 'surrender_knight'),
        (a) => -((view.exp?.knights ?? []).find((k) => k.vertex === a.vertex)?.level ?? 0),
      )?.x;
    case 'relocate_knight':
      return best(
        of(legal, 'relocate_knight'),
        (a) =>
          vertexScore(view, a.vertex, w, c.mine, c.pips) +
          (verts(view, view.robber).includes(a.vertex) ? 1 : 0),
      )?.x;
    case 'academy_pick':
      return best(of(legal, 'academy_pick'), (a) => lack[a.resource] * 10 + w.resource[a.resource])
        ?.x;
    default:
      return undefined;
  }
}

const cityWorth = (view: PlayerView, v: number, w: Weights): number => {
  const p = vertexPips(view, v);
  return RESOURCES.reduce((n, r) => n + p[r] * w.resource[r], 0);
};
