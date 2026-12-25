/**
 * The sea under the menu and table mode, alive like the water of a computer game (src/render/ambient.ts,
 * the same times): it drifts, glints, and now and then a few gulls cross. Everything here only moves
 * by transform and opacity, and it rests while the tab is hidden.
 */
import { h } from './dom';
import { MS, motionMs } from './motion';
import { s } from './svg';

// looks only: chance here never touches the game's seeded randomness
const rnd = Math.random;
const GLINTS = 5;

/** Runs `beat` again and again, `wait()` apart, for as long as `el` is on the page. */
function pulse(el: HTMLElement, first: number, wait: () => number, beat: () => void): void {
  const step = (): void => {
    if (!el.isConnected) return;
    if (!document.hidden) beat();
    window.setTimeout(step, wait());
  };
  window.setTimeout(step, first);
}

/** One layer behind every screen of the page. A computer game paints its own sea over it. */
export function startSea(): { asleep(on: boolean): void } {
  const glints = Array.from({ length: GLINTS }, () => h('i', { cls: 'glint' }));
  const el = h(
    'div',
    { cls: 'sea', attrs: { 'aria-hidden': 'true' } },
    h('i', { cls: 'water' }),
    ...glints,
  );
  document.body.prepend(el);
  let next = 0;
  pulse(
    el,
    MS.glintWait,
    () => MS.glintWait + rnd() * MS.glintMore,
    () => {
      const g = glints[next++ % GLINTS] as HTMLElement;
      const ms = el.hidden ? 0 : motionMs('glint');
      if (ms === 0) return;
      g.style.translate = `${rnd() * window.innerWidth}px ${rnd() * window.innerHeight}px`;
      const turn = rnd() * 90;
      g.animate(
        [
          { opacity: 0, scale: '0.2', rotate: `${turn}deg` },
          { opacity: 0.75, scale: '1', rotate: `${turn + 15}deg`, offset: 0.15 },
          { opacity: 0, scale: '0.45', rotate: `${turn + 45}deg` },
        ],
        ms,
      );
    },
  );
  return { asleep: (on) => void (el.hidden = on) };
}

const bird = (): HTMLElement =>
  h(
    'i',
    { cls: 'gull' },
    s(
      'svg',
      { viewBox: '-26 -16 52 22' },
      s('path', { class: 'under', d: 'M-22-2.500Q-10-10.500 0 2.500Q10-10.500 22-2.500' }),
      s('path', { d: 'M-22-5Q-10-13 0 0Q10-13 22-5' }),
    ),
  );

/** The layer for gulls: over an island, under the controls. It takes no clicks. */
export function sky(): HTMLElement {
  const flock = h('div', { cls: 'flock' }, bird(), bird(), bird());
  const el = h('div', { cls: 'sky', attrs: { 'aria-hidden': 'true' } }, flock);
  pulse(
    el,
    MS.gullFirst,
    () => MS.gullWait + rnd() * MS.gullMore,
    () => {
      const ms = motionMs('gull');
      if (ms === 0) return;
      const y = el.clientHeight * (0.22 + rnd() * 0.35);
      const far = el.clientWidth + 220;
      flock.lastElementChild?.classList.toggle('home', rnd() < 0.5);
      flock.classList.add('up');
      flock.animate(
        // a shallow arc, in steps too small to see
        Array.from({ length: 13 }, (_, i) => ({
          translate: `${-60 + (i / 12) * far}px ${y - Math.sin((i / 12) * Math.PI) * 60}px`,
        })),
        ms,
      ).onfinish = () => flock.classList.remove('up');
    },
  );
  return el;
}
