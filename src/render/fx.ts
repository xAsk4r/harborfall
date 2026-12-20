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
      r.elapsed += dt;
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
