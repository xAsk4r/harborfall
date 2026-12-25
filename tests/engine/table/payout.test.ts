/** The table must pay what the bot game pays: 200 positions of real bot games, same dice. */
import { describe, expect, it } from 'vitest';
import {
  applyAction,
  createGame,
  getLegalActions,
  choiceActor,
  topologyFor,
  type Action,
  type Card,
  type GameEvent,
  type GameState,
  type PlayerId,
} from '../../../src/engine';
import { nextInt } from '../../../src/engine/rng';
import { must, rigRoll } from '../helpers';

type Pile = Record<string, number>;
const CONFIGS = [
  { mode: 'base' },
  { mode: 'expansion' },
  { mode: 'base', map: 'great_isle' },
  { mode: 'expansion', map: 'great_isle' },
] as const;
const EACH = 50;

/** Random play up to roll number `n`; null when the game ended first. */
function position(seed: number, n: number, config: (typeof CONFIGS)[number]): GameState | null {
  let s = createGame({ seed, ...config });
  let pick = seed * 977 + 5;
  for (let rolls = 0; s.phase !== 'game_over';) {
    if (s.phase === 'roll' && ++rolls > n) return s;
    const who =
      s.phase === 'discard'
        ? (s.discardsOwed.findIndex((x) => x > 0) as PlayerId)
        : s.phase === 'gold'
          ? (s.sea?.gold[0] as PlayerId)
          : s.phase === 'exp_choice'
            ? (choiceActor(s) as PlayerId)
            : s.current;
    // building first makes positions that pay
    const legal = getLegalActions(s, who).filter((a) => !a.type.includes('trade'));
    const builds = legal.filter((a) => /^(build|improve)/.test(a.type));
    const from = builds.length > 0 ? builds : legal;
    let k: number;
    [k, pick] = nextInt(pick, from.length);
    s = must(s, from[k] as Action).state;
  }
  return null;
}

/** Empty hands and a full bank for both games, so no pile runs out: the table cannot know piles. */
function emptied(s: GameState): GameState {
  const none = { wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 };
  const full = { wood: 19, brick: 19, wool: 19, grain: 19, ore: 19 };
  const com = { fabric: 0, ingot: 0, scroll: 0 };
  return {
    ...s,
    bank: full,
    players: s.players.map((p) => ({ ...p, hand: none })),
    ...(s.exp === undefined
      ? {}
      : {
          exp: {
            ...s.exp,
            commodities: s.players.map(() => com),
            commodityBank: { fabric: 12, ingot: 12, scroll: 12 },
          },
        }),
  };
}

const asTable = (s: GameState): GameState => ({
  ...s,
  devDeck: [],
  players: s.players.map((p) => ({ ...p, devCards: [], newDevCards: [] })),
  table: { points: s.players.map(() => 0) },
  ...(s.exp === undefined
    ? {}
    : {
        exp: {
          ...s.exp,
          decks: { commerce: [], council: [], academy: [] },
          boons: s.players.map(() => []),
          boonVp: s.players.map(() => []),
        },
      }),
});

/** Rolls and answers whatever comes before the payout, the same way in both games. */
function roll(start: GameState): { state: GameState; events: GameEvent[] } {
  let { state, events } = must(start, { type: 'roll_dice', player: start.current });
  while (
    state.phase === 'exp_choice' &&
    (state.exp?.choice?.kind === 'pillage' || state.exp?.choice?.kind === 'boon')
  ) {
    const who = choiceActor(state) as PlayerId;
    const r = applyAction(state, getLegalActions(state, who)[0]);
    if (!r.ok) throw new Error(r.error.message);
    state = r.state;
    events = [...events, ...r.events];
  }
  return { state, events: [...events] };
}

/** Random games rarely settle on gold or reach academy 3: every other position gets both. */
function enriched(s: GameState, seed: number): GameState {
  if (seed % 2 === 0) return s;
  const topo = topologyFor(s.board);
  const open = (v: number) =>
    s.vertices[v] === null && !(s.exp?.knights ?? []).some((k) => k.vertex === v);
  const golds = s.board.hexes.flatMap((h, i) => (h.terrain === 'gold' ? [i] : []));
  const isle = golds[seed % golds.length];
  const spots = isle === undefined ? [] : (topo.hexVertices[isle] ?? []).filter(open);
  const vertices = s.vertices.map((b, v) =>
    v === spots[0]
      ? { owner: (seed % 4) as PlayerId, kind: 'city' as const }
      : v === spots[3]
        ? { owner: ((seed + 1) % 4) as PlayerId, kind: 'settlement' as const }
        : b,
  );
  const token = isle === undefined ? null : (s.board.hexes[isle]?.token ?? null);
  const exp = s.exp && {
    ...s.exp,
    improvements: s.exp.improvements.map((r) => ({ ...r, academy: Math.max(3, r.academy) })),
  };
  const next = { ...s, vertices, ...(exp ? { exp } : {}) };
  return token === null ? next : rigRoll(next, token);
}

const add = (to: Pile, card: Card, n: number) => (to[card] = (to[card] ?? 0) + n);

describe('payout', () => {
  it('equals the bot game on 200 positions', () => {
    let compared = 0;
    let cards = 0;
    let gold = 0;
    let academy = 0;
    for (const config of CONFIGS) {
      let done = 0;
      for (let seed = 1; done < EACH; seed++) {
        const at = position(seed, 12 + ((seed * 13) % 60), config);
        if (at === null) continue;
        const start = enriched(emptied(at), seed);
        const bot = roll(start);
        if ((bot.state.lastRoll?.[0] ?? 0) + (bot.state.lastRoll?.[1] ?? 0) === 7) continue;
        const table = roll(asTable(start));
        expect(table.state.lastRoll).toEqual(bot.state.lastRoll);
        const paid: Pile[] = [{}, {}, {}, {}];
        for (const e of table.events) {
          if (e.type === 'resources_produced') add(paid[e.player] as Pile, e.resource, e.amount);
          if (e.type === 'commodities_produced') add(paid[e.player] as Pile, e.commodity, e.amount);
        }
        const held = bot.state.players.map((p, i): Pile => {
          const all = { ...p.hand, ...(bot.state.exp?.commodities[i] ?? {}) };
          return Object.fromEntries(Object.entries(all).filter(([, n]) => n > 0));
        });
        expect(paid).toEqual(held);
        const picks = table.events.flatMap((e) =>
          e.type === 'gold_due' ? Array<PlayerId>(e.count).fill(e.player) : [],
        );
        expect(picks).toEqual(bot.state.sea?.gold ?? []);
        const c = bot.state.exp?.choice;
        const waiting =
          c?.kind === 'academy' ? c.queue : picks.length > 0 ? (bot.state.sea?.academy ?? []) : [];
        const due = table.events.flatMap((e) => (e.type === 'academy_due' ? [e.player] : []));
        expect(due).toEqual(waiting);
        cards += paid.reduce((n, p) => n + Object.values(p).reduce((a, b) => a + b, 0), 0);
        gold += picks.length;
        academy += due.length;
        done++;
        compared++;
      }
    }
    expect(compared).toBe(200);
    // the positions must exercise the payout, not agree on nothing
    expect(cards).toBeGreaterThan(200);
    expect(gold).toBeGreaterThan(20);
    expect(academy).toBeGreaterThan(20);
    console.info(`payout: ${compared} positions, ${cards} cards, ${gold} gold, ${academy} academy`);
  }, 120_000);
});
