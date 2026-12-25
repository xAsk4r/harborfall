/**
 * The opening of a game: the island is laid on the sea, the numbers settle, then the interface
 * arrives. The parts are styles (`.opening` in motion.css) or the board renderer; this is its clock.
 */
import { motionMs, MS } from './motion';

/**
 * Keeps the interface of `screen` away until the island lies there, and shows it at once when someone
 * taps or presses a key. `done` hears when the opening is over, or runs at once when nothing may move.
 */
export function opening(screen: HTMLElement, done: () => void): { skip(): void } {
  const ms = motionMs('open');
  if (ms === 0) {
    done();
    return { skip: () => undefined };
  }
  let stage: 'land' | 'bars' | 'over' = 'land';
  const bars = () => {
    if (stage !== 'land') return;
    stage = 'bars';
    screen.classList.remove('bare');
  };
  const over = () => {
    if (stage === 'over') return;
    bars();
    stage = 'over';
    screen.classList.remove('opening');
    window.clearTimeout(first);
    window.clearTimeout(last);
    for (const e of ['pointerdown', 'keydown'] as const)
      removeEventListener(e, over, { capture: true });
    done();
  };
  screen.classList.add('opening', 'bare');
  const first = window.setTimeout(bars, (ms * MS.barsAt) / MS.open);
  const last = window.setTimeout(over, ms);
  for (const e of ['pointerdown', 'keydown'] as const) addEventListener(e, over, { capture: true });
  return { skip: over };
}
