import type { PlayerId } from '../engine';
import { DEFAULT_THEME, css } from '../render/theme';
import { h } from './dom';
import { motionMs } from './motion';

type Who = PlayerId | 'bank';

/**
 * Short-lived decoration over the HUD: banners, pulses and rising points. It has its own layer
 * because the HUD rebuilds its panels on every update, which would cut an animation on them short.
 * The layer takes no clicks and is hidden from screen readers; nothing waits for it.
 */
export class Moments {
  readonly root = h('div', { cls: 'hud-fx', attrs: { 'aria-hidden': 'true' } });
  private current: HTMLElement | null = null;
  private readonly lastPulse = new Map<Who, number>();

  constructor(private readonly anchor: (who: Who) => { x: number; y: number } | null) {}

  /** A ribbon in the player's color sweeps in over the board, holds, and leaves. */
  banner(player: PlayerId, icon: string, title: string, sub?: string, wait = 0): void {
    const ms = motionMs(sub ? 2200 : 1400);
    if (ms === 0) return;
    this.current?.remove();
    const seat = DEFAULT_THEME.players[player];
    const el = h(
      'div',
      {
        cls: `banner${sub ? ' award-banner' : ''}`,
        style: { '--pc': css(seat?.color ?? 0x5a3a22), '--pd': css(seat?.dark ?? 0x3e2414) },
      },
      h('span', { cls: 'b-icon', text: icon }),
      h('span', { cls: 'b-text' }, h('b', { text: title }), sub ? h('span', { text: sub }) : null),
    );
    this.root.append(el);
    this.current = el;
    this.run(
      el,
      [
        { opacity: 0, transform: 'scaleX(0.2) scaleY(0.7)' },
        { opacity: 1, transform: 'scaleX(1.05) scaleY(1.05)', offset: 0.13 },
        { opacity: 1, transform: 'none', offset: 0.2 },
        { opacity: 1, transform: 'none', offset: 0.84 },
        { opacity: 0, transform: 'translateY(-26px) scale(0.96)' },
      ],
      ms,
      motionMs(wait),
    );
  }

  /** A ring spreads from someone's cards or panel. */
  pulse(who: Who): void {
    const ms = motionMs(520);
    const now = performance.now();
    // a dozen cards landing together make one pulse, not a strobe
    if (ms === 0 || now - (this.lastPulse.get(who) ?? -Infinity) < 220) return;
    this.lastPulse.set(who, now);
    const el = this.spawn('pulse', who);
    if (el)
      this.run(
        el,
        [
          { opacity: 0.9, transform: 'translate(-50%, -50%) scale(0.35)' },
          { opacity: 0, transform: 'translate(-50%, -50%) scale(1.25)' },
        ],
        ms,
      );
  }

  /** "+1" rises from the panel of whoever just scored. */
  gain(who: PlayerId, points: number): void {
    const ms = motionMs(1300);
    if (ms === 0) return;
    const el = this.spawn('gain', who);
    if (!el) return;
    el.textContent = `+${points}`;
    this.run(
      el,
      [
        { opacity: 0, transform: 'translate(-50%, -20%) scale(0.4)' },
        { opacity: 1, transform: 'translate(-50%, -60%) scale(1.25)', offset: 0.18 },
        { opacity: 1, transform: 'translate(-50%, -80%) scale(1)', offset: 0.7 },
        { opacity: 0, transform: 'translate(-50%, -150%) scale(1)' },
      ],
      ms,
    );
  }

  /** A quick swell of a lasting HUD part. It scales about its middle, so no measured spot moves. */
  pop(el: HTMLElement): void {
    const ms = motionMs(320);
    if (ms === 0) return;
    el.animate([{ scale: '1' }, { scale: '1.09', offset: 0.35 }, { scale: '1' }], {
      duration: ms,
      easing: 'ease-out',
    });
  }

  private spawn(cls: string, who: Who): HTMLElement | null {
    const p = this.anchor(who);
    if (!p) return null;
    const el = h('div', { cls });
    // physical sides: the anchor is a screen position, the same in both writing directions
    el.style.left = `${p.x}px`;
    el.style.top = `${p.y}px`;
    this.root.append(el);
    return el;
  }

  private run(el: HTMLElement, frames: Keyframe[], duration: number, delay = 0): void {
    const a = el.animate(frames, { duration, delay, easing: 'ease-out', fill: 'both' });
    a.onfinish = () => el.remove();
  }
}
