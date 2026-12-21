import { describe, expect, it } from 'vitest';
import {
  createBot,
  createBotRng,
  decideSync,
  nextActor,
  type Difficulty,
  type Bot,
  type BotRng,
} from '../../src/bots';
import { determinize } from '../../src/bots/lookahead/determinize';
import {
  applyAction,
  canonicalJson,
  createGame,
  getLegalActions,
  viewFor,
  type GameMode,
} from '../../src/engine';

function play(mode: GameMode, levels: readonly Difficulty[], seed: number, turns: number) {
  let s = createGame({ seed, mode });
  const bots: Bot[] = levels.map(createBot);
  const rngs: BotRng[] = [0, 1, 2, 3].map((p) => createBotRng(seed * 31 + p + 1));
  let fallbacks = 0;
  while (s.phase !== 'game_over' && s.turnNumber <= turns) {
    const who = nextActor(s);
    const bot = bots[who] as Bot;
    const rng = rngs[who] as BotRng;
    const d = decideSync(bot, viewFor(s, who), getLegalActions(s, who), rng);
    if (d.fallback) fallbacks++;
    const r = applyAction(s, d.action);
    if (!r.ok) throw new Error(r.error.message);
    s = r.state;
  }
  return { s, fallbacks };
}

describe('difficulty levels', () => {
  for (const mode of ['base', 'expansion'] as const) {
    it(`${mode}: every level answers with legal actions and replays identically`, () => {
      const mix = ['easy', 'normal', 'hard', 'hard'] as readonly Difficulty[];
      const a = play(mode, mix, 3, 25);
      const b = play(mode, mix, 3, 25);
      expect(a.fallbacks).toBe(0);
      expect(canonicalJson(a.s)).toBe(canonicalJson(b.s));
    });
  }
});

describe('determinize', () => {
  it('rebuilds a state consistent with the view and never copies hidden cards', () => {
    const { s } = play('expansion', ['normal', 'normal', 'normal', 'normal'], 5, 12);
    const view = viewFor(s, 1);
    const d = determinize(view, createBotRng(9));
    expect(d.players[1]).toEqual(s.players[1]);
    for (const o of view.others) {
      const hand = d.players[o.id]?.hand;
      const com = d.exp?.commodities[o.id];
      const n = Object.values(hand ?? {}).reduce((x, y) => x + y, 0);
      const c = Object.values(com ?? {}).reduce((x, y) => x + y, 0);
      expect(n + c).toBe(o.handCount);
    }
    // the sampler is a pure function of (view, rng seed)
    expect(canonicalJson(determinize(view, createBotRng(9)))).toBe(canonicalJson(d));
    expect(d.rng).not.toBe(s.rng);
  });
});
