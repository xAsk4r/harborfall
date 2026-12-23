import { describe, expect, it } from 'vitest';
import type { Ticker } from 'pixi.js';
import type { GameEvent } from '../../src/engine';
import { bouncePose, DROP_HIT, dropPose, Tweener } from '../../src/render/fx';
import { dealStep, momentOf } from '../../src/render/moment';

/** A ticker driven by hand. */
function clock() {
  let step: ((t: Ticker) => void) | null = null;
  const ticker = { add: (fn: (t: Ticker) => void) => (step = fn) } as unknown as Ticker;
  return { ticker, tick: (ms: number) => step?.({ deltaMS: ms } as Ticker) };
}

describe('poses', () => {
  it('drops a piece from its start height and leaves it exactly in place', () => {
    expect(dropPose(0)).toEqual({ lift: 1, sx: 1, sy: 1 });
    expect(dropPose(1)).toEqual({ lift: 0, sx: 1, sy: 1 });
    // flattest right after it lands, then nearly settled
    expect(dropPose(DROP_HIT).sy).toBeLessThan(0.8);
    expect(dropPose(0.98).sy).toBeCloseTo(1, 2);
    expect(dropPose(DROP_HIT).lift).toBe(0);
  });

  it('bounces a die lower each time and ends on the table', () => {
    const tops = [0, 1, 2, 3].map((hits) =>
      Math.max(
        ...Array.from({ length: 1000 }, (_, i) => bouncePose(i / 1000))
          .filter((p) => p.hits === hits)
          .map((p) => p.height),
      ),
    );
    expect(tops).toEqual([...tops].sort((a, b) => b - a));
    expect(tops[0]).toBe(1);
    expect(bouncePose(1)).toEqual({ height: 0, hits: 4 });
  });
});

describe('Tweener', () => {
  it('finishes sooner while rushed', () => {
    const { ticker, tick } = clock();
    const t = new Tweener(ticker, false);
    void t.run(1000, () => undefined);
    tick(200);
    t.rush = 4;
    tick(200);
    expect(t.busy).toBe(false);
  });

  it('jumps to the end with reduced motion', () => {
    const { ticker } = clock();
    const seen: number[] = [];
    void new Tweener(ticker, true).run(1000, (k) => seen.push(k));
    expect(seen).toEqual([1]);
  });
});

describe('moments', () => {
  it('maps the events the HUD answers and ignores the rest', () => {
    expect(momentOf({ type: 'turn_started', player: 2 })).toEqual({ kind: 'turn', player: 2 });
    expect(momentOf({ type: 'longest_road_changed', holder: 1 })).toEqual({
      kind: 'route',
      player: 1,
    });
    expect(momentOf({ type: 'largest_army_changed', holder: null })).toBeNull();
    expect(momentOf({ type: 'trade_cancelled' })).toBeNull();
  });

  it('deals a rich roll in the same time as a modest one', () => {
    const got = (amount: number): GameEvent => ({
      type: 'resources_produced',
      player: 0,
      resource: 'wood',
      amount,
    });
    expect(dealStep([got(2)], 90)).toBe(90);
    expect(dealStep([got(10), got(10)], 90, 640) * 20).toBeCloseTo(640);
    expect(dealStep([], 90)).toBe(90);
  });
});
