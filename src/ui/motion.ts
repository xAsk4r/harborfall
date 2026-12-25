import { cssEase, type Motion } from '../render/motion';
import { DEFAULT_THEME } from '../render/theme';
import type { Settings } from './model';

export const { ms: MS, go: GO, ease: EASE, rush: RUSH, fast: FAST } = DEFAULT_THEME.motion;
/** A time by its name in the motion set, so no screen can bring numbers of its own. */
export type Ms = keyof Motion['ms'];

const curves = new Map<keyof Motion['ease'], string>();
/** A curve of the set for the Web Animations API. */
export function curve(name: keyof Motion['ease']): string {
  const known = curves.get(name) ?? cssEase(EASE[name]);
  curves.set(name, known);
  return known;
}

/**
 * How much the page may move, kept on <html> because dialogs live outside the HUD. The styles in
 * motion.css only apply when it says `full` or `fast`.
 */
export function setMotion(s: Settings): void {
  document.documentElement.dataset['motion'] = s.skip
    ? 'off'
    : s.speed === 'fast'
      ? 'fast'
      : 'full';
}

/** How long it takes at the current pace, or 0 when nothing may move (skip, `?still`, reduced motion). */
export function motionMs(name: Ms): number {
  const level = document.documentElement.dataset['motion'];
  if (level !== 'full' && level !== 'fast') return 0;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 0;
  return level === 'fast' ? MS[name] * FAST : MS[name];
}
