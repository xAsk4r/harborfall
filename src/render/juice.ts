import type { Container } from 'pixi.js';
import { Sprite, type Ticker } from 'pixi.js';
import { linear, type Tweener } from './fx';
import { artRng } from './layout';
import type { Baked, FxTextures } from './textures';
import { DEFAULT_THEME } from './theme';

const { ms: MS, ease } = DEFAULT_THEME.motion;
const WHITE = DEFAULT_THEME.fx.white;

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Burst {
  readonly shape: 'mote' | 'spark';
  readonly n: number;
  readonly colors: readonly number[];
  /** Units per second (world or screen units, as the layer). */
  readonly speed: number;
  /** Radius in units. */
  readonly size: number;
  readonly life: number;
  /** Downward pull in units per second squared. */
  readonly gravity?: number;
  /** Vertical squeeze of the spread: under 1 makes a puff hug the ground. */
  readonly flat?: number;
  /** Particles start anywhere within this distance. */
  readonly area?: number;
  readonly alpha?: number;
}

interface Particle {
  readonly s: Sprite;
  vx: number;
  vy: number;
  gravity: number;
  age: number;
  life: number;
  scale: number;
  spin: number;
  alpha: number;
}

/** Enough for two bursts at once; more would only be noise. */
const MAX_PARTICLES = 260;

/**
 * Decoration on top of the event animations: particles, rings, glows and a small board nudge.
 * Nothing here is awaited by the playback and nothing touches a sprite it does not own, so an effect
 * can neither hold up the player nor break a piece. With reduced motion every call does nothing.
 */
export class Juice {
  private readonly live: Particle[] = [];
  private readonly free: Sprite[] = [];
  private readonly rnd = artRng(2024);
  private nudge = { k: 1, px: 0 };

  constructor(
    ticker: Ticker,
    private readonly tween: Tweener,
    private readonly tex: FxTextures,
    private readonly world: Container,
  ) {
    ticker.add((t) => this.step(t.deltaMS * tween.speed));
  }

  get off(): boolean {
    return this.tween.reduced;
  }

  /** Particles in flight (for tests). */
  get count(): number {
    return this.live.length;
  }

  burst(layer: Container, at: Point, o: Burst): void {
    if (this.off) return;
    const zoom = this.boost(layer);
    for (let i = 0; i < o.n && this.live.length < MAX_PARTICLES; i++) {
      const b = this.tex[o.shape];
      const s = this.free.pop() ?? new Sprite();
      s.texture = b.texture;
      s.anchor.set(b.anchor.x, b.anchor.y);
      s.tint = o.colors[i % o.colors.length] ?? WHITE;
      // evenly spread directions with some jitter look fuller than pure chance
      const dir = ((i + this.rnd()) / o.n) * Math.PI * 2;
      const v = o.speed * zoom * (0.45 + 0.55 * this.rnd());
      const flat = o.flat ?? 1;
      const off = (o.area ?? 0) * Math.sqrt(this.rnd());
      s.position.set(at.x + Math.cos(dir) * off, at.y + Math.sin(dir) * off * flat);
      s.rotation = this.rnd() * Math.PI;
      s.visible = true;
      layer.addChild(s);
      this.live.push({
        s,
        vx: Math.cos(dir) * v,
        vy: Math.sin(dir) * v * flat,
        gravity: (o.gravity ?? 0) * zoom,
        age: 0,
        life: o.life * (0.7 + 0.3 * this.rnd()),
        scale: ((o.size * zoom) / 16) * (0.6 + 0.6 * this.rnd()),
        spin: (this.rnd() - 0.5) * 5,
        alpha: o.alpha ?? 1,
      });
      this.pose(this.live[this.live.length - 1] as Particle);
    }
  }

  /** A ring that spreads from `at` and fades. */
  ring(layer: Container, at: Point, color: number, radius: number, ms = MS.pulse, flat = 1): void {
    if (this.off) return;
    const s = this.own(layer, this.tex.ring, at, color);
    const reach = radius * this.boost(layer);
    void this.tween
      .run(
        ms,
        (k) => {
          const r = (reach / 56) * (0.25 + 0.75 * k);
          s.scale.set(r, r * flat);
          s.alpha = (1 - k) * 0.9;
        },
        ease.arrive,
      )
      .then(() => s.destroy());
  }

  /** A hex lights up twice, quickly then softly, with its number copied on top and jumping. */
  glowHex(
    layer: Container,
    at: Point,
    color: number,
    token: { readonly baked: Baked; readonly scale: number } | null,
    ms: number,
    strength = 1,
  ): void {
    if (this.off) return;
    const s = this.own(layer, this.tex.hex, at, color);
    const copy = token ? this.own(layer, token.baked, at) : null;
    void this.tween
      .run(
        ms,
        (k) => {
          const pulse = Math.abs(Math.sin(k * Math.PI * 2)) * (1 - k * 0.45);
          s.alpha = pulse * strength;
          s.scale.set(1 + 0.03 * pulse);
          if (!copy || !token) return;
          const hop = Math.max(0, Math.sin(Math.min(1, k * 2) * Math.PI));
          copy.scale.set(token.scale * (1 + 0.34 * hop * strength));
        },
        linear,
      )
      .then(() => {
        s.destroy();
        copy?.destroy();
      });
  }

  /** Light runs along lines of the board (a road network), each a little after the one before. */
  sweep(
    layer: Container,
    lines: readonly { readonly x: number; readonly y: number; readonly angle: number }[],
    length: number,
    color: number,
    ms: number,
  ): void {
    if (this.off || lines.length === 0) return;
    const glows = lines.map((l) => {
      const s = this.own(layer, this.tex.mote, l, color);
      s.rotation = l.angle;
      s.scale.set((length * 1.25) / 32, 1.1);
      s.alpha = 0;
      return s;
    });
    // every line is lit for 40% of the time, the first at once and the last at the end
    void this.tween
      .run(
        ms,
        (k) =>
          glows.forEach((s, i) => {
            const t = (k - (0.6 * i) / glows.length) / 0.4;
            s.alpha = t > 0 && t < 1 ? Math.sin(t * Math.PI) : 0;
          }),
        linear,
      )
      .then(() => glows.forEach((s) => s.destroy()));
  }

  /** The board dips by `px` screen pixels and settles: weight, not an earthquake. */
  thud(px: number): void {
    if (this.off) return;
    this.nudge = { k: 0, px };
  }

  /** A board shown small would swallow its effects: they grow as it shrinks. */
  private boost(layer: Container): number {
    return layer.parent === this.world ? Math.min(2.4, Math.max(1, 0.8 / this.world.scale.x)) : 1;
  }

  private own(layer: Container, b: Baked, at: Point, tint = WHITE): Sprite {
    const s = new Sprite(b.texture);
    s.anchor.set(b.anchor.x, b.anchor.y);
    s.scale.set(b.scale);
    s.position.set(at.x, at.y);
    s.tint = tint;
    layer.addChild(s);
    return s;
  }

  private pose(p: Particle): void {
    const k = p.age / p.life;
    // pops in, then shrinks and fades
    p.s.scale.set(p.scale * (k < 0.12 ? k / 0.12 : 1 - 0.55 * k));
    p.s.alpha = p.alpha * (1 - k ** 3);
  }

  private step(dt: number): void {
    this.stepNudge(dt);
    if (this.live.length === 0) return;
    const sec = dt / 1000;
    // particles brake in the air, whatever the frame rate
    const drag = Math.exp(-2.1 * sec);
    let keep = 0;
    for (const p of this.live) {
      p.age += dt;
      if (p.age >= p.life || this.off) {
        p.s.removeFromParent();
        this.free.push(p.s);
        continue;
      }
      p.vx *= drag;
      p.vy = p.vy * drag + p.gravity * sec;
      p.s.x += p.vx * sec;
      p.s.y += p.vy * sec;
      p.s.rotation += p.spin * sec;
      this.pose(p);
      this.live[keep++] = p;
    }
    this.live.length = keep;
  }

  /** Moves the world's pivot, never its position, which panning and fitting own. */
  private stepNudge(dt: number): void {
    const n = this.nudge;
    if (n.k >= 1) return;
    n.k = this.off ? 1 : Math.min(1, n.k + dt / MS.thud);
    const y = n.k >= 1 ? 0 : -n.px * Math.sin(n.k * Math.PI * 2.5) * (1 - n.k) ** 2;
    this.world.pivot.y = y / this.world.scale.y;
  }
}
