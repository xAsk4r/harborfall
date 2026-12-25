import type { SoundId } from './sounds';

/** How the board is being played while a sound starts. */
export interface Playing {
  /** A computer opponent does it: softer than what people do. */
  readonly quiet: boolean;
  /** How much faster than normal the board moves. */
  readonly pace: number;
}

export interface SoundListener {
  play(id: SoundId, how: Playing): void;
  /** The board got faster or slower while sounds may still be ringing. */
  pace?(pace: number): void;
}

const listeners: SoundListener[] = [];
let quiet = false;
let pace = 1;

/** The one way to make a sound. What an id sounds like is written in `sounds.ts`. */
export const sound = {
  play(id: SoundId): void {
    for (const l of listeners) l.play(id, { quiet, pace });
  },
  /** Set by whoever plays the board, for everything that starts from now on. */
  set quiet(on: boolean) {
    quiet = on;
  },
  set pace(x: number) {
    if (x === pace) return;
    pace = x;
    for (const l of listeners) l.pace?.(x);
  },
  /** Returns an unsubscribe function. */
  on(l: SoundListener): () => void {
    listeners.push(l);
    return () => {
      const i = listeners.indexOf(l);
      if (i >= 0) listeners.splice(i, 1);
    };
  },
};
