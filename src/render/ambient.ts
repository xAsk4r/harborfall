import { Container, Sprite, type Application, type TilingSprite } from 'pixi.js';
import type { Juice } from './juice';
import { artRng } from './layout';
import type { FxTextures } from './textures';
import { DEFAULT_THEME } from './theme';

const { ms, go } = DEFAULT_THEME.motion;

/** Life around the island when nobody moves: drifting water, sun glints and a few passing gulls. */
export class Ambient {
  private readonly rnd = artRng(77);
  private glint = 0;
  private gullWait = ms.gullFirst;
  private flock: { root: Container; birds: Sprite[]; age: number; ms: number; y: number } | null =
    null;

  constructor(
    private readonly app: Application,
    private readonly water: TilingSprite,
    /** Under the board: glints only show on open water. */
    private readonly below: Container,
    private readonly above: Container,
    private readonly tex: FxTextures,
    private readonly juice: Juice,
  ) {
    app.ticker.add((t) => this.step(t.deltaMS));
  }

  private step(dt: number): void {
    if (this.juice.off) {
      this.land();
      return;
    }
    const drift = (dt * go.drift) / ms.drift;
    this.water.tilePosition.x += drift;
    this.water.tilePosition.y += drift / 2;
    const { width, height } = this.app.screen;
    this.glint -= dt;
    if (this.glint <= 0) {
      this.glint = ms.glintWait + this.rnd() * ms.glintMore;
      this.juice.burst(
        this.below,
        { x: this.rnd() * width, y: this.rnd() * height },
        {
          shape: 'spark',
          n: 1,
          colors: [DEFAULT_THEME.fx.glint],
          speed: 0,
          size: 9,
          life: ms.glint,
          alpha: 0.75,
        },
      );
    }
    this.gullWait -= dt;
    if (this.gullWait <= 0 && !this.flock) this.takeOff(height);
    if (this.flock) this.fly(dt, width);
  }

  private takeOff(height: number): void {
    const root = new Container();
    const birds = Array.from({ length: 2 + Math.floor(this.rnd() * 2) }, (_, i) => {
      const s = new Sprite(this.tex.gull.texture);
      s.anchor.set(0.5);
      s.position.set(-i * 44, (i % 2 ? 1 : -1) * i * 13);
      s.scale.set(0.8 - i * 0.12);
      root.addChild(s);
      return s;
    });
    this.above.addChildAt(root, 0);
    this.flock = { root, birds, age: 0, ms: ms.gull, y: height * (0.22 + this.rnd() * 0.35) };
  }

  private fly(dt: number, width: number): void {
    const f = this.flock;
    if (!f) return;
    f.age += dt;
    const k = f.age / f.ms;
    if (k >= 1) {
      this.land();
      return;
    }
    f.root.position.set(-60 + k * (width + 220), f.y - Math.sin(k * Math.PI) * 60);
    f.birds.forEach((s, i) => {
      // a few wing beats, then a glide
      const t = f.age / 1000 + i * 0.7;
      const beat = t % 3 < 1.5 ? Math.sin(t * 13) : 0.35;
      s.scale.y = Math.abs(s.scale.x) * (0.75 + 0.45 * beat);
    });
  }

  private land(): void {
    if (!this.flock) return;
    this.flock.root.destroy({ children: true });
    this.flock = null;
    this.gullWait = ms.gullWait + this.rnd() * ms.gullMore;
  }
}
