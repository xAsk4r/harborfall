import type { Settings } from './model';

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

/** `ms` at the current pace, or 0 when nothing may move (skip setting, `?still`, reduced motion). */
export function motionMs(ms: number): number {
  const level = document.documentElement.dataset['motion'];
  if (level !== 'full' && level !== 'fast') return 0;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 0;
  return level === 'fast' ? ms * 0.5 : ms;
}
