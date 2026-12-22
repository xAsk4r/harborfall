/** Sound-effect hooks. No audio files yet: listeners can be attached later (Phase 5). */
export type Sfx =
  'dice' | 'build' | 'trade' | 'robber' | 'card' | 'win' | 'sail' | 'reveal' | 'bonus';

type Listener = (sfx: Sfx) => void;
const listeners: Listener[] = [];

export const sound = {
  play(sfx: Sfx): void {
    for (const l of listeners) l(sfx);
  },
  /** Returns an unsubscribe function. */
  on(l: Listener): () => void {
    listeners.push(l);
    return () => {
      const i = listeners.indexOf(l);
      if (i >= 0) listeners.splice(i, 1);
    };
  },
};
