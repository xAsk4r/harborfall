import type { PlayerId } from '../engine';
import { ART_IMAGES } from '../render/artManifest';
import type { CardId } from './cards';
import { card } from './cards';
import { h } from './dom';
import { icon, type IconId } from './icons';
import { GO, MS, curve, motionMs, type Ms } from './motion';
import { cardBack, turnOver } from './paper';
import { seatVars } from './parts';

type Who = PlayerId | 'bank';
interface Point {
  readonly x: number;
  readonly y: number;
}
export interface Ribbon {
  /** Whose colours it wears. */
  readonly seat: number;
  readonly sign: IconId;
  readonly title: string;
  readonly sub?: string;
  /** Waits until something else has been seen. */
  readonly wait?: Ms;
  /** Whoever should read it sits across the table. */
  readonly flip?: boolean;
  /** The longship runs in from open water first, and lies there while people read. */
  readonly landfall?: boolean;
}

/** Physical sides: every place here is a spot on the screen, the same in both writing directions. */
const stand = (el: HTMLElement, p: Point): HTMLElement => {
  el.style.left = `${p.x}px`;
  el.style.top = `${p.y}px`;
  return el;
};

/**
 * Short-lived decoration over the screen of a game, in a layer of its own: ribbons, pulses, rising
 * points, cards on their way. The layer takes no clicks and is hidden from screen readers; nothing
 * waits for it. Only one thing at a time asks for attention: a new one takes the place of the last.
 */
export class Moments {
  readonly root = h('div', { cls: 'hud-fx', attrs: { 'aria-hidden': 'true' } });
  private current: HTMLElement | null = null;
  private readonly lastPulse = new Map<number | 'bank', number>();

  constructor(private readonly anchor: (who: Who) => Point | null) {}

  /** A ribbon in the player's color sweeps in over the board, holds, and leaves. */
  banner(o: Ribbon): void {
    const ms = motionMs(o.sub ? 'news' : 'ribbon');
    if (ms === 0) return;
    const el = h(
      'div',
      { cls: `banner${o.sub ? ' award-banner' : ''}`, style: seatVars(o.seat) },
      icon(o.sign),
      h(
        'span',
        { cls: 'b-text' },
        h('b', { text: o.title }),
        o.sub ? h('span', { text: o.sub }) : null,
      ),
    );
    const wait = o.wait === undefined ? 0 : motionMs(o.wait);
    const ship = o.landfall
      ? h('img', { cls: 'landfall', attrs: { src: ART_IMAGES['longship'], alt: '' } })
      : null;
    this.attend(h('div', { cls: o.flip ? 'view flip' : 'view' }, ship, el));
    if (ship) {
      const come = motionMs('raidShip') / (wait + ms);
      this.run(
        ship,
        [
          { opacity: 0, translate: '-60vw 0', rotate: '-6deg' },
          { opacity: 1, translate: '-40vw 0', rotate: '-4deg', offset: come * 0.3 },
          { opacity: 1, translate: '0 0', rotate: '0deg', offset: come },
          { opacity: 1, translate: '0 0', rotate: '0deg', offset: 0.9 },
          { opacity: 0, translate: `0 ${GO.sink}px`, rotate: '0deg' },
        ],
        wait + ms,
      );
    }
    this.run(
      el,
      [
        { opacity: 0, transform: 'scaleX(0.2) scaleY(0.7)' },
        { opacity: 1, transform: 'scaleX(1.05) scaleY(1.05)', offset: 0.13 },
        { opacity: 1, transform: 'none', offset: 0.2 },
        { opacity: 1, transform: 'none', offset: 0.84 },
        { opacity: 0, transform: `translateY(${-GO.ribbon}px) scale(0.96)` },
      ],
      ms,
      wait,
    );
  }

  /** Someone laid a card: it turns over beside their panel so that everyone can read its name. */
  played(who: PlayerId, id: CardId): void {
    const ms = motionMs('ribbon');
    const at = this.anchor(who);
    if (ms === 0 || !at) return;
    const face = card(id, { size: 'hand' });
    const el = h('div', { cls: 'played' }, face);
    // beside the panel, on the side where the board is
    const left = at.x < window.innerWidth / 2;
    this.attend(stand(el, { x: at.x + (left ? 1 : -1) * GO.toss, y: at.y }));
    // a panel at the edge of the screen: the whole card still has to be on it
    const half = el.offsetHeight * 0.75 + 8;
    el.style.top = `${Math.max(half, Math.min(at.y, window.innerHeight - half))}px`;
    turnOver(face);
    this.run(
      el,
      [
        { opacity: 0, transform: `translate(${left ? -120 : 20}%, -50%) scale(0.6)` },
        { opacity: 1, transform: 'translate(-50%, -50%) scale(1.5)', offset: 0.2 },
        { opacity: 1, transform: 'translate(-50%, -50%) scale(1.5)', offset: 0.84 },
        { opacity: 0, transform: 'translate(-50%, -80%) scale(1.4)' },
      ],
      ms,
    );
  }

  /** The brass ring goes from the place that was on turn to the next one. */
  handOver(from: DOMRect, to: DOMRect): void {
    const ms = motionMs('slide');
    if (ms === 0) return;
    const ring = stand(h('i', { cls: 'ring' }), { x: to.left, y: to.top });
    ring.style.width = `${to.width}px`;
    ring.style.height = `${to.height}px`;
    this.root.append(ring);
    this.run(
      ring,
      [
        {
          translate: `${from.left - to.left}px ${from.top - to.top}px`,
          scale: `${from.width / to.width} ${from.height / to.height}`,
        },
        { translate: '0 0', scale: '1' },
      ],
      ms,
      0,
      'glide',
    );
  }

  /** A card goes face down from one spot to another; `there` hears when it has come. */
  deal(from: Point, to: Point, nth: number, there: () => void): void {
    const ms = motionMs('card');
    if (ms === 0) return there();
    const el = stand(h('div', { cls: 'dealt' }, cardBack()), to);
    this.root.append(el);
    const [dx, dy] = [from.x - to.x, from.y - to.y];
    const steps = 12;
    this.run(
      el,
      Array.from({ length: steps + 1 }, (_, i) => {
        const k = i / steps;
        const arc = 4 * k * (1 - k);
        return {
          opacity: k === 0 ? 0 : k === 1 ? 0.4 : 1,
          translate: `${dx * (1 - k)}px ${dy * (1 - k) - arc * GO.arc}px`,
          scale: String(0.5 + 0.75 * arc),
          rotate: `${(1 - k) * 34}deg`,
        };
      }),
      ms,
      nth * motionMs('step'),
      'glide',
      there,
    );
  }

  /** A ring spreads from someone's cards or panel. */
  pulse(who: Who): void {
    const ms = motionMs('pulse');
    const now = performance.now();
    // a dozen cards landing together make one pulse, not a strobe
    if (ms === 0 || now - (this.lastPulse.get(who) ?? -Infinity) < MS.gap) return;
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
    const at = this.anchor(who);
    if (at) this.rise(at, points, false);
  }

  /** The same "+1" from any spot, away from whoever reads it. */
  rise(at: Point, points: number, flip: boolean): void {
    const ms = motionMs('gain');
    if (ms === 0) return;
    const el = stand(h('div', { cls: 'gain', text: `+${points}` }), at);
    this.root.append(el);
    const turn = flip ? ' rotate(180deg)' : '';
    this.run(
      el,
      [
        { opacity: 0, transform: `translate(-50%, -50%)${turn} translateY(30%) scale(0.4)` },
        {
          opacity: 1,
          transform: `translate(-50%, -50%)${turn} translateY(-10%) scale(1.25)`,
          offset: 0.18,
        },
        {
          opacity: 1,
          transform: `translate(-50%, -50%)${turn} translateY(-30%) scale(1)`,
          offset: 0.7,
        },
        { opacity: 0, transform: `translate(-50%, -50%)${turn} translateY(-100%) scale(1)` },
      ],
      ms,
    );
  }

  /** A quick swell of a lasting part. It scales about its middle, so no measured spot moves. */
  pop(el: HTMLElement): void {
    const ms = motionMs('pop');
    if (ms === 0) return;
    el.animate([{ scale: '1' }, { scale: '1.09', offset: 0.35 }, { scale: '1' }], {
      duration: ms,
      easing: curve('arrive'),
    });
  }

  /** Something that was not there a moment ago lands in its place. */
  appear(el: HTMLElement): void {
    const ms = motionMs('pop');
    if (ms === 0) return;
    el.animate(
      [
        { opacity: 0, scale: '0.4' },
        { opacity: 1, scale: '1' },
      ],
      { duration: ms, easing: curve('settle') },
    );
  }

  /** A line of text that says something new slips into its place. */
  slip(el: HTMLElement): void {
    const ms = motionMs('line');
    if (ms === 0) return;
    el.animate(
      [
        { opacity: 0, translate: `0 ${GO.line}px` },
        { opacity: 1, translate: '0 0' },
      ],
      { duration: ms, easing: curve('arrive') },
    );
  }

  /** What asked for attention makes way for the next thing that happens. */
  quiet(): void {
    const el = this.current;
    this.current = null;
    if (!el) return;
    for (const a of el.getAnimations({ subtree: true })) a.pause();
    this.run(el, [{ opacity: 1 }, { opacity: 0 }], motionMs('leave'));
  }

  private attend(el: HTMLElement): void {
    this.current?.remove();
    this.current = el;
    this.root.append(el);
  }

  private spawn(cls: string, who: Who): HTMLElement | null {
    const p = this.anchor(who);
    if (!p) return null;
    const el = stand(h('div', { cls }), p);
    this.root.append(el);
    return el;
  }

  private run(
    el: HTMLElement,
    frames: Keyframe[],
    duration: number,
    delay = 0,
    ease: Parameters<typeof curve>[0] = 'arrive',
    then: () => void = () => undefined,
  ): void {
    const a = el.animate(frames, { duration, delay, easing: curve(ease), fill: 'both' });
    a.onfinish = () => {
      // a turned view goes with what it carried
      (el.parentElement?.classList.contains('view') ? el.parentElement : el).remove();
      then();
    };
  }
}
