/** The steps of one moment, each at its time after the start. */
import { RUSH } from './motion';

export interface Cues {
  /** Someone tapped: what is left comes faster. */
  rush(): void;
  /** What is left happens now, because something else has to go on. */
  finish(): void;
  /** What is left never happens. */
  stop(): void;
}

export function cues(steps: readonly (readonly [at: number, run: () => void])[]): Cues {
  const left = [...steps].sort((a, b) => a[0] - b[0]);
  /** How far the moment has got, when that was, and how fast it goes. */
  let at = 0;
  let since = performance.now();
  let rate = 1;
  let timer = 0;
  const next = (): void => {
    const step = left[0];
    if (!step) return;
    timer = window.setTimeout(
      () => {
        at = step[0];
        since = performance.now();
        left.shift();
        step[1]();
        next();
      },
      Math.max(0, (step[0] - at) / rate),
    );
  };
  next();
  return {
    rush() {
      if (rate !== 1) return;
      window.clearTimeout(timer);
      at += performance.now() - since;
      since = performance.now();
      rate = RUSH;
      next();
    },
    finish() {
      window.clearTimeout(timer);
      while (left.length > 0) left.shift()?.[1]();
    },
    stop() {
      window.clearTimeout(timer);
      left.length = 0;
    },
  };
}
