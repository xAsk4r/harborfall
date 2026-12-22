import type { Ticker } from 'pixi.js';

export type Ease = (t: number) => number;
export const linear: Ease = (t) => t;
export const easeOutCubic: Ease = (t) => 1 - (1 - t) ** 3;
export const easeInOutCubic: Ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOutBack: Ease = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
};

/** A thrown die: height above the table (1 = highest) and how many times it has touched down. */
export function bouncePose(k: number): { height: number; hits: number } {
  // each hop is lower and shorter than the last, as if gravity stayed the same
  const hops = [
    [0, 0.34, 1],
    [0.34, 0.66, 0.42],
    [0.66, 0.86, 0.15],
    [0.86, 1, 0.04],
  ] as const;
  const i = hops.findIndex(([, end]) => k < end);
  if (i < 0) return { height: 0, hits: hops.length };
  const [start, end, top] = hops[i] as (typeof hops)[number];
  const t = (k - start) / (end - start);
  // the first hop starts at its top: the die leaves a hand
  return { height: i === 0 ? 1 - t * t : top * 4 * t * (1 - t), hits: i };
}

/** Where in `dropPose` the piece touches the board. */
export const DROP_HIT = 0.46;

/** A piece falling onto the board: lift (1 = start height), then squash and stretch that settles. */
export function dropPose(k: number): { lift: number; sx: number; sy: number } {
  if (k >= 1) return { lift: 0, sx: 1, sy: 1 };
  if (k < DROP_HIT) {
    const t = k / DROP_HIT;
    return { lift: 1 - t * t, sx: 1 - 0.08 * t, sy: 1 + 0.12 * t };
  }
  const u = (k - DROP_HIT) / (1 - DROP_HIT);
  const wobble = Math.cos(u * Math.PI * 3) * (1 - u) ** 2 * 0.26;
  return { lift: 0, sx: 1 + wobble * 0.8, sy: 1 - wobble };
}

interface Running {
  elapsed: number;
  readonly duration: number;
  readonly update: (k: number) => void;
  readonly ease: Ease;
  readonly resolve: () => void;
}

/**
 * Minimal tween runner on the Pixi ticker. With reduced motion every tween
 * jumps straight to its end state, so nothing tumbles or flies.
 */
export class Tweener {
  private running: Running[] = [];

  /** Playback speed multiplier: 2 makes every tween take half as long. */
  speed = 1;

  /** Extra factor while the player hurries the current animations along (see `BoardRenderer.play`). */
  rush = 1;

  constructor(
    ticker: Ticker,
    public reduced: boolean,
  ) {
    ticker.add((t) => this.step(t.deltaMS));
  }

  get busy(): boolean {
    return this.running.length > 0;
  }

  run(duration: number, update: (k: number) => void, ease: Ease = easeOutCubic): Promise<void> {
    if (this.reduced || duration <= 0) {
      update(1);
      return Promise.resolve();
    }
    update(0);
    return new Promise((resolve) =>
      this.running.push({ elapsed: 0, duration: duration / this.speed, update, ease, resolve }),
    );
  }

  wait(ms: number): Promise<void> {
    return this.reduced ? Promise.resolve() : this.run(ms, () => undefined, linear);
  }

  private step(dt: number): void {
    if (this.running.length === 0) return;
    const done: Running[] = [];
    for (const r of this.running) {
      r.elapsed += dt * this.rush;
      const t = Math.min(1, r.elapsed / r.duration);
      r.update(r.ease(t));
      if (t >= 1) done.push(r);
    }
    if (done.length > 0) {
      this.running = this.running.filter((r) => !done.includes(r));
      for (const r of done) r.resolve();
    }
  }
}
