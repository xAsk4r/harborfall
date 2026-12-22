import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WEIGHTS,
  createBotRng,
  createHeuristicBot,
  createRandomBot,
  decide,
  decideSync,
  nextActor,
  type Bot,
  type BotRng,
} from '../../src/bots';
import { boardPips, production, vertexScore } from '../../src/bots/heuristic/board';
import {
  applyAction,
  createGame,
  getLegalActions,
  hashState,
  viewFor,
  TOPOLOGY,
  type GameEvent,
  type GameState,
  type PlayerId,
} from '../../src/engine';
import { build, give, hand, hexVerts, mainState, must, productionBoard } from '../engine/helpers';

function playGame(
  seed: number,
  make: (p: number) => Bot,
  cap = 400,
): { s: GameState; events: GameEvent[]; fallbacks: number } {
  let s = createGame({ seed });
  const bots = [0, 1, 2, 3].map(make);
  const rngs = [0, 1, 2, 3].map((p) => createBotRng(seed * 31 + p));
  const events: GameEvent[] = [];
  let fallbacks = 0;
  while (s.phase !== 'game_over' && s.turnNumber <= cap) {
    const who = nextActor(s);
    const d = decideSync(
      bots[who] as Bot,
      viewFor(s, who),
      getLegalActions(s, who),
      rngs[who] as BotRng,
    );
    if (d.fallback) fallbacks++;
    const r = applyAction(s, d.action);
    if (!r.ok) throw new Error(`${d.action.type}: ${r.error.message}`);
    s = r.state;
    events.push(...r.events);
  }
  return { s, events, fallbacks };
}

describe('HeuristicBot', () => {
  it('is deterministic: same seed gives the identical final state', () => {
    for (const seed of [1, 2, 3]) {
      const a = playGame(seed, () => createHeuristicBot());
      const b = playGame(seed, () => createHeuristicBot());
      expect(hashState(a.s)).toBe(hashState(b.s));
    }
  });

  it('finishes games without ever leaving the legal list, and uses trading and dev cards', () => {
    const seen: Record<string, number> = {};
    for (const seed of [1, 2, 3, 4]) {
      const g = playGame(seed, () => createHeuristicBot());
      expect(g.fallbacks).toBe(0);
      expect(g.s.phase).toBe('game_over');
      for (const e of g.events) seen[e.type] = (seen[e.type] ?? 0) + 1;
    }
    expect(seen['bank_traded'] ?? 0).toBeGreaterThan(0);
    expect(seen['dev_card_bought'] ?? 0).toBeGreaterThan(0);
    expect(seen['built'] ?? 0).toBeGreaterThan(0);
  });

  it('offers at most maxOffersPerTurn trades per turn; weights can disable offers', () => {
    const count = (weights: typeof DEFAULT_WEIGHTS) => {
      const perTurn: Record<number, number> = {};
      let s = createGame({ seed: 7 });
      const bots = [0, 1, 2, 3].map(() => createHeuristicBot({ weights }));
      const rngs = [0, 1, 2, 3].map((p) => createBotRng(p));
      while (s.phase !== 'game_over' && s.turnNumber <= 200) {
        const who = nextActor(s);
        const d = decideSync(
          bots[who] as Bot,
          viewFor(s, who),
          getLegalActions(s, who),
          rngs[who] as BotRng,
        );
        if (d.action.type === 'propose_trade')
          perTurn[s.turnNumber] = (perTurn[s.turnNumber] ?? 0) + 1;
        s = must(s, d.action).state;
      }
      return Math.max(0, ...Object.values(perTurn));
    };
    expect(count(DEFAULT_WEIGHTS)).toBeLessThanOrEqual(3);
    expect(count({ ...DEFAULT_WEIGHTS, maxOffersPerTurn: 0 })).toBe(0);
  });

  it('setup: takes the best-scoring legal settlement spot', () => {
    const s = createGame({ seed: 11 });
    const view = viewFor(s, 0);
    const legal = getLegalActions(s, 0);
    const a = createHeuristicBot().chooseAction(view, legal, createBotRng(1));
    if (a.type !== 'place_setup_settlement') throw new Error('expected a settlement');
    const score = (v: number) =>
      vertexScore(view, v, DEFAULT_WEIGHTS, production(view, 0), boardPips(view));
    const best = Math.max(
      ...legal.map((x) => (x.type === 'place_setup_settlement' ? score(x.vertex) : -1)),
    );
    expect(score(a.vertex)).toBe(best);
  });

  it('setup: places the road toward a free good spot', () => {
    let s = createGame({ seed: 11 });
    const bot = createHeuristicBot();
    const first = bot.chooseAction(viewFor(s, 0), getLegalActions(s, 0), createBotRng(1));
    s = must(s, first).state;
    const road2 = bot.chooseAction(viewFor(s, 0), getLegalActions(s, 0), createBotRng(1));
    expect(road2.type).toBe('place_setup_road');
    expect(applyAction(s, road2).ok).toBe(true);
  });

  it('robber: avoids its own hex and targets an opponent', () => {
    const s0 = productionBoard();
    const only = (h: number, other: number) =>
      hexVerts(h).find((v) => !hexVerts(other).includes(v)) as number;
    let s = build(s0, only(1, 0), 0); // mine on the token-8 hills
    s = build(s, only(0, 1), 1, 'city'); // opponent city on the token-8 forest
    s = { ...s, phase: 'move_robber', current: 0 };
    const a = createHeuristicBot().chooseAction(
      viewFor(s, 0),
      getLegalActions(s, 0),
      createBotRng(1),
    );
    expect(a).toEqual({ type: 'move_robber', player: 0, hex: 0 });
  });

  it('victim: picks the leader', () => {
    let s = mainState();
    for (const v of [2, 10, 20, 30]) s = build(s, v, 2, 'city');
    s = build(s, 40, 1);
    const view = viewFor(s, 0);
    expect(createHeuristicBot().chooseVictim(view, [1, 2], createBotRng(1))).toBe(2);
  });

  describe('trade responses', () => {
    // player 1 has no network yet, so its goal is a development card (ore + wool + grain): only wool is missing
    const base = (): GameState => give(mainState(1, 0), 1, { wood: 3, grain: 1, ore: 1 });
    const offer = (
      give: Partial<Record<'wool' | 'ore' | 'grain' | 'wood', number>>,
      want: Partial<Record<'wool' | 'ore' | 'grain' | 'wood', number>>,
    ) =>
      ({
        from: 0 as PlayerId,
        give: hand(give),
        want: hand(want),
        responses: [null, null, null, null],
        countered: false,
      }) as const;

    it('accepts a deal that moves it toward its goal', () => {
      const s = base();
      expect(
        createHeuristicBot().respondToTrade(
          viewFor(s, 1),
          offer({ wool: 1 }, { wood: 1 }),
          createBotRng(1),
        ),
      ).toBe('accept');
    });
    it('rejects a deal it cannot pay, and a deal that does not help', () => {
      const s = base();
      const bot = createHeuristicBot();
      expect(
        bot.respondToTrade(viewFor(s, 1), offer({ wool: 1 }, { ore: 5 }), createBotRng(1)),
      ).toBe('reject');
      const r = bot.respondToTrade(viewFor(s, 1), offer({ ore: 1 }, { wood: 1 }), createBotRng(1));
      expect(r).not.toBe('accept');
    });
    it('does not feed a player two points or less from winning', () => {
      let s = base();
      for (const v of [2, 12, 32, 40]) s = build(s, v, 0, 'city'); // 8 public points
      expect(
        createHeuristicBot().respondToTrade(
          viewFor(s, 1),
          offer({ wool: 1 }, { wood: 1 }),
          createBotRng(1),
        ),
      ).toBe('reject');
    });
    it('counters by asking for the card it needs, at the same price', () => {
      const r = createHeuristicBot().respondToTrade(
        viewFor(base(), 1),
        offer({ ore: 1 }, { wood: 1 }),
        createBotRng(1),
      );
      expect(r).toEqual({ counter: { give: hand({ wool: 1 }), want: hand({ wood: 1 }) } });
    });
  });

  it('discard: returns exactly the requested number of owned cards, keeping what the goal needs', () => {
    let s = give(mainState(), 0, { wood: 3, brick: 1, wool: 1, grain: 2, ore: 1 });
    s = { ...s, phase: 'discard', discardsOwed: [4, 0, 0, 0] };
    const d = createHeuristicBot().chooseDiscard(viewFor(s, 0), 4, createBotRng(1));
    expect(Object.values(d).reduce((a, b) => a + b, 0)).toBe(4);
    for (const r of ['wood', 'brick', 'wool', 'grain', 'ore'] as const)
      expect(d[r]).toBeLessThanOrEqual(s.players[0]?.hand[r] ?? 0);
    expect(applyAction(s, { type: 'discard', player: 0, cards: d }).ok).toBe(true);
  });

  it('decide() is async, validates against the legal list and falls back safely', async () => {
    const s = createGame({ seed: 3 });
    const legal = getLegalActions(s, 0);
    const a = await decide(createHeuristicBot(), viewFor(s, 0), legal, createBotRng(1));
    expect(legal).toContainEqual(a);
    const broken: Bot = {
      ...createRandomBot(),
      chooseAction: () => ({ type: 'roll_dice', player: 0 }),
    };
    const d = decideSync(broken, viewFor(s, 0), legal, createBotRng(1));
    expect(d.fallback).toBe(true);
    expect(d.action).toEqual(legal[0]);
    expect(() => decideSync(broken, viewFor(s, 0), [], createBotRng(1))).toThrow();
  });

  it('a tiny time budget still returns a legal action', () => {
    const s = createGame({ seed: 5 });
    const legal = getLegalActions(s, 0);
    const bot = createHeuristicBot({ budgetMs: 0 });
    expect(legal).toContainEqual(bot.chooseAction(viewFor(s, 0), legal, createBotRng(1)));
  });

  it('plays a full game against random bots and wins', () => {
    const g = playGame(1, (p) => (p === 0 ? createHeuristicBot() : createRandomBot()));
    expect(g.s.winner).toBe(0);
    expect(TOPOLOGY.hexes.length).toBe(19);
  });
});

describe('offers with commodities', () => {
  const none = hand({});
  const com = (h: Partial<{ fabric: number; ingot: number; scroll: number }>) => ({
    fabric: 0,
    ingot: 0,
    scroll: 0,
    ...h,
  });
  /** Seat 1 owns a city (so commodities matter to it) and has wood to spare. */
  const view = () => {
    const base = createGame({ seed: 1, mode: 'expansion' });
    const s = build({ ...base, phase: 'main', current: 0 }, 4, 1, 'city');
    return viewFor(give(s, 1, { wood: 5 }), 1);
  };
  const reply = (terms: object) =>
    createHeuristicBot().respondToTrade(
      view(),
      {
        from: 0,
        give: none,
        want: none,
        responses: [null, null, null, null],
        countered: false,
        ...terms,
      },
      createBotRng(1),
    );

  it('takes a commodity for a spare resource', () => {
    expect(reply({ giveCom: com({ scroll: 1 }), want: hand({ wood: 1 }) })).toBe('accept');
  });

  it('refuses to give a commodity it does not hold, or one for nothing useful', () => {
    expect(reply({ give: hand({ wood: 1 }), wantCom: com({ scroll: 1 }) })).toBe('reject');
  });
});
