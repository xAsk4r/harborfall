import {
  BOONS,
  COMMODITIES,
  COMMODITY_SUPPLY,
  RESOURCES,
  type BoonId,
  type Card,
  type CommodityHand,
  type DevCard,
  type GameState,
  type Hand,
  type HexTile,
  type PlayerState,
  type PlayerView,
  type Track,
} from '../../engine';
import type { BotRng } from '../types';

/** The engine's bank holds 19 of each resource (BANK_PER_RESOURCE); not exported by the engine. */
const RESOURCE_SUPPLY = 19;

function shuffle<T>(xs: T[], rng: BotRng): T[] {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [xs[i], xs[j]] = [xs[j] as T, xs[i] as T];
  }
  return xs;
}

const emptyHand = (): Hand => ({ wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 });
const emptyComm = (): CommodityHand => ({ fabric: 0, ingot: 0, scroll: 0 });

/** Terrain and tokens for the unexplored hexes, shuffled from the public pool. */
function dealHidden(view: PlayerView, sea: NonNullable<PlayerView['sea']>, rng: BotRng) {
  const { hiddenPool, ...pub } = sea;
  const terrains = shuffle([...hiddenPool.terrains], rng);
  const tokens = shuffle([...hiddenPool.tokens], rng);
  const hexes: HexTile[] = [...view.board.hexes];
  let k = 0;
  sea.hidden.forEach((h, i) => {
    const terrain = terrains[i] as HexTile['terrain'];
    const token = terrain === 'sea' || terrain === 'desert' ? null : (tokens[k++] ?? null);
    hexes[h] = { terrain, token };
  });
  return { sea: pub, board: { ...view.board, hexes } };
}

/**
 * One full game state consistent with what `view` shows: the opponents' hidden cards are dealt at
 * random from the cards nobody can see, and (sea module) unexplored hexes are dealt from the
 * publicly known pool of what they may still be. Nothing here reads the deck order or the RNG; the stand-in
 * rng and the placeholder decks exist only so the engine can run one action.
 */
export function determinize(view: PlayerView, rng: BotRng): GameState {
  const { viewer, devDeckCount, me, others, exp, myCommodities, myBoons, sea, ...rest } = view;
  void rest.peek;

  const pool: Card[] = [];
  for (const r of RESOURCES) {
    const n = RESOURCE_SUPPLY - view.bank[r] - me.hand[r];
    for (let i = 0; i < n; i++) pool.push(r);
  }
  if (exp !== undefined) {
    for (const c of COMMODITIES) {
      const n = COMMODITY_SUPPLY - exp.commodityBank[c] - (myCommodities?.[c] ?? 0);
      for (let i = 0; i < n; i++) pool.push(c);
    }
  }
  shuffle(pool, rng);

  const hands = new Map<number, { hand: Hand; comm: CommodityHand }>();
  for (const o of others) {
    const hand = emptyHand();
    const comm = emptyComm();
    for (let i = 0; i < o.handCount; i++) {
      const c = pool.pop();
      if (c === undefined) break;
      if ((COMMODITIES as readonly string[]).includes(c)) comm[c as keyof CommodityHand]++;
      else hand[c as keyof Hand]++;
    }
    hands.set(o.id, { hand, comm });
  }

  const players: PlayerState[] = [0, 1, 2, 3].map((id) => {
    if (id === viewer) return me;
    const o = others.find((x) => x.id === id) as (typeof others)[number];
    const h = hands.get(id) as { hand: Hand };
    return {
      hand: h.hand,
      devCards: Array<DevCard>(o.devCardCount).fill('knight'),
      newDevCards: [],
      piecesLeft: o.piecesLeft,
      knightsPlayed: o.knightsPlayed,
    };
  });

  const state = {
    ...rest,
    ...(sea !== undefined ? dealHidden(view, sea, rng) : {}),
    rng: rng.int(0x7fffffff),
    devDeck: Array<DevCard>(devDeckCount).fill('knight'),
    players,
  } as unknown as GameState;
  if (exp === undefined) return state;

  const { deckCounts, boonCounts, ...pub } = exp;
  const unseen: BoonId[] = BOONS.filter((b) => b.vp === 0).flatMap((b) =>
    Array<BoonId>(b.count).fill(b.id),
  );
  for (const c of myBoons ?? []) {
    const i = unseen.indexOf(c);
    if (i >= 0) unseen.splice(i, 1);
  }
  shuffle(unseen, rng);
  const boons = [0, 1, 2, 3].map((id) =>
    id === viewer ? [...(myBoons ?? [])] : unseen.splice(0, boonCounts[id] ?? 0),
  );
  const decks = {} as Record<Track, BoonId[]>;
  for (const t of ['commerce', 'council', 'academy'] as const)
    decks[t] = unseen
      .filter((c) => BOONS.some((b) => b.id === c && b.deck === t))
      .slice(0, deckCounts[t]);
  const commodities = [0, 1, 2, 3].map((id) =>
    id === viewer
      ? (myCommodities ?? emptyComm())
      : (hands.get(id) as { comm: CommodityHand }).comm,
  );
  return { ...state, exp: { ...pub, commodities, boons, decks } };
}
