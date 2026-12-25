/** The one way from screen to screen, for the menu and both modes. */
import { curve, motionMs } from './motion';

/** `in`: towards the board. `out`: back from it. */
export type Way = 'in' | 'out';

let now: ViewTransition | null = null;

/** When the picture of the last step is over, for a step that no player asked for. */
export const settled = (): Promise<void> =>
  now ? now.finished.catch(() => undefined).then(() => undefined) : Promise.resolve();

/**
 * Puts another screen in place of this one: `swap` does the work. The old screen goes the way the
 * player goes and the next one comes from there; the sea between them never stops (motion.css). A
 * browser without view transitions fades instead, and nothing moves when nothing may. Resolves as soon
 * as the new screen stands, so nobody waits for the picture.
 */
export function goTo(way: Way, swap: () => void): Promise<void> {
  // another step before the last one was over: its picture ends here
  now?.skipTransition();
  const page = document.documentElement;
  const ms = motionMs('screen');
  if (ms === 0 || document.hidden || !('startViewTransition' in document)) {
    swap();
    const fade = motionMs('fade');
    if (fade > 0 && !document.hidden)
      document
        .getElementById('app')
        ?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fade, easing: curve('arrive') });
    return Promise.resolve();
  }
  page.dataset['going'] = way;
  const v = document.startViewTransition(swap);
  now = v;
  // the new screen already works underneath, so whoever is quicker than the picture sees it at once
  const skip = () => v.skipTransition();
  for (const e of ['pointerdown', 'keydown'] as const) addEventListener(e, skip, { capture: true });
  const over = () => {
    for (const e of ['pointerdown', 'keydown'] as const)
      removeEventListener(e, skip, { capture: true });
    if (now !== v) return;
    now = null;
    delete page.dataset['going'];
  };
  // a skipped picture rejects `ready`; that is no error
  v.ready.catch(() => undefined);
  v.finished.then(over, over);
  return v.updateCallbackDone;
}
