import { css } from '../render/theme';
import { h } from './dom';
import { motionMs } from './motion';

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  turn: number;
  spin: number;
  flutter: number;
  readonly w: number;
  readonly color: string;
}

const PAPER = [0xffd34d, 0xf4ead2, 0x2f7a8a];
const LIFE = 5200;

/**
 * One shower of paper over a dialog: two cannons at the bottom corners, then it flutters down and
 * is gone. Drawn on a single canvas that takes no clicks; it stops when the dialog closes.
 */
export function confetti(host: HTMLElement, colors: readonly number[], count: number): void {
  const life = motionMs(LIFE);
  if (life === 0) return;
  const canvas = h('canvas', { cls: 'confetti', attrs: { 'aria-hidden': 'true' } });
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  host.append(canvas);
  const w = (canvas.width = window.innerWidth);
  const ht = (canvas.height = window.innerHeight);
  // looks only: chance here never touches the game's seeded randomness
  const rnd = Math.random;
  const power = Math.sqrt(ht) * 0.052;
  const inks = [...colors, ...colors, ...PAPER].map(css);
  const pieces: Piece[] = Array.from({ length: count }, (_, i) => {
    const left = i % 2 === 0;
    return {
      x: left ? 0 : w,
      y: ht * 0.92,
      vx: (left ? 1 : -1) * (0.12 + rnd() * 0.88) * Math.min(1.1, w / 1100),
      vy: -power * (0.55 + rnd() * 0.45),
      turn: rnd() * Math.PI,
      spin: (rnd() - 0.5) * 0.012,
      flutter: rnd() * Math.PI * 2,
      w: 7 + rnd() * 7,
      color: inks[i % inks.length] as string,
    };
  });
  const start = performance.now();
  let last = start;
  const frame = (now: number) => {
    const age = now - start;
    if (!canvas.isConnected || age > life) {
      canvas.remove();
      return;
    }
    // a long frame must not fling the pieces across the screen
    const dt = Math.min(40, now - last);
    last = now;
    ctx.clearRect(0, 0, w, ht);
    ctx.globalAlpha = Math.min(1, (life - age) / 900);
    for (const p of pieces) {
      p.vx *= 1 - 0.0011 * dt;
      p.vy = Math.min(0.17, p.vy + 0.0016 * dt);
      p.flutter += 0.006 * dt;
      p.turn += p.spin * dt;
      p.x += (p.vx + Math.sin(p.flutter) * 0.05) * dt;
      p.y += p.vy * dt;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.turn);
      // the paper turns over: its height swings through zero
      ctx.scale(1, Math.cos(p.flutter * 1.7));
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.w / 3, p.w, p.w * 0.66);
      ctx.restore();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
