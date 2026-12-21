import {
  Application,
  Container,
  FillGradient,
  Graphics,
  Polygon,
  Circle,
  Sprite,
  Text,
  TilingSprite,
  type FederatedPointerEvent,
} from 'pixi.js';
import {
  TERRAIN_RESOURCE,
  TOPOLOGY,
  type Board,
  type Building,
  type GameEvent,
  type Knight,
  type PlayerId,
  type Resource,
  type Track,
} from '../engine';
import type { Baked as BakedT } from './textures';
import { easeInOutCubic, easeOutBack, easeOutCubic, linear, Tweener } from './fx';
import { artRng, createLayout, type Layout } from './layout';
import { sound } from './sound';
import type { OmenKey } from './expansionArt';
import { buildTextures, patternRect, type Baked, type TextureSet } from './textures';
import { DEFAULT_THEME, type Theme } from './theme';

/** The only state the renderer reads: public board facts (works for GameState and PlayerView). */
export interface RenderState {
  readonly board: Board;
  readonly vertices: readonly (Building | null)[];
  readonly edges: readonly (PlayerId | null)[];
  readonly robber: number;
  /** Expansion pieces (public facts only); absent in base games. */
  readonly exp?: ExpView;
}

export interface ExpView {
  readonly knights: readonly Knight[];
  readonly ramparts: readonly number[];
  readonly metropolis: Readonly<Record<Track, number | null>>;
  readonly caravan: { readonly owner: PlayerId; readonly hex: number } | null;
  readonly raiders: number;
}

/** A raider attack, handed to the app for its full-screen moment. */
export interface RaidInfo {
  readonly strength: number;
  readonly defense: number;
  readonly defended: boolean;
  readonly pillaged: readonly PlayerId[];
  readonly guardians: readonly PlayerId[];
}

export interface Targets {
  readonly vertices: readonly number[];
  readonly edges: readonly number[];
  readonly hexes: readonly number[];
}
export type Pick = { readonly kind: 'vertex' | 'edge' | 'hex'; readonly id: number };

export interface RendererOptions {
  readonly theme?: Theme;
  /** Screen position (canvas pixels) of a player's hand, or of the bank. */
  readonly anchorFor?: (who: PlayerId | 'bank') => { x: number; y: number } | null;
  /** Space (px) covered by HUD on each side, kept clear when fitting the board. */
  readonly insets?: () => { top: number; right: number; bottom: number; left: number };
  readonly reducedMotion?: boolean;
  /** Accessible name of the canvas (Arabic text supplied by the app). */
  readonly label?: string;
  /** Keyboard focus moved to a legal spot (index is 1-based), or none are available. */
  readonly onFocus?: (f: (Pick & { index: number; total: number }) | null) => void;
  /** Plays the raider attack moment (DOM overlay); the board waits for it. */
  readonly onRaid?: (raid: RaidInfo) => Promise<void>;
}

export interface DevReport {
  readonly expected: number;
  readonly highlighted: number;
  readonly missing: readonly string[];
  readonly extra: readonly string[];
}

const sprite = (b: Baked): Sprite => {
  const s = new Sprite(b.texture);
  s.anchor.set(b.anchor.x, b.anchor.y);
  return s;
};

/** Pixi scene for the board. Holds no game rules: it draws state and animates events. */
export class BoardRenderer {
  readonly app: Application;
  private readonly theme: Theme;
  private readonly L: Layout;
  private readonly tex: TextureSet;
  private readonly tween: Tweener;
  private readonly opts: RendererOptions;

  private readonly table = new Container();
  private readonly world = new Container();
  private readonly roads = new Graphics();
  private readonly buildings = new Container();
  private readonly robberLayer = new Container();
  private readonly highlights = new Container();
  private readonly devLayer = new Container();
  private readonly worldFx = new Container();
  private readonly raiderLayer = new Container();
  private tokensLayer = new Container();
  private xSprites: Container[] = [];
  private shipSprite: Sprite | null = null;
  private shownRaiders = 0;
  private shownExp: ExpView | null = null;
  private readonly screenFx = new Container();
  private woodSprite!: TilingSprite;
  private vignette = new Graphics();
  private robberSprite!: Sprite;
  private robberShadow!: Sprite;

  /** What is currently drawn (may lag the game state while animating). */
  private shownVertices: (Building | null)[] = [];
  private shownEdges: (PlayerId | null)[] = [];
  private shownRobber = -1;
  private pieceSprites = new Map<number, Sprite>();
  private board: Board;
  private highlighted = new Set<string>();
  private onPick: ((p: Pick) => void) | null = null;
  private order: Pick[] = [];
  private focusIdx = -1;
  private focusRing = new Graphics();
  private dragged = false;
  private userView = false;

  private constructor(
    app: Application,
    state: RenderState,
    opts: RendererOptions,
    tex: TextureSet,
  ) {
    this.app = app;
    this.opts = opts;
    this.theme = opts.theme ?? DEFAULT_THEME;
    this.L = createLayout(this.theme.hexRadius);
    this.board = state.board;
    this.tex = tex;
    this.tween = new Tweener(app.ticker, opts.reducedMotion ?? false);
    this.buildStage(state);
  }

  static async create(
    host: HTMLElement,
    state: RenderState,
    opts: RendererOptions = {},
  ): Promise<BoardRenderer> {
    const app = new Application();
    await app.init({
      resizeTo: host,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      background: (opts.theme ?? DEFAULT_THEME).table.base,
    });
    host.appendChild(app.canvas);
    app.canvas.tabIndex = 0;
    app.canvas.setAttribute('role', 'application');
    if (opts.label) app.canvas.setAttribute('aria-label', opts.label);
    const tex = await buildTextures(app.renderer, opts.theme ?? DEFAULT_THEME);
    const r = new BoardRenderer(app, state, opts, tex);
    r.onResize = () => r.fit();
    window.addEventListener('resize', r.onResize);
    return r;
  }

  private onResize: (() => void) | null = null;

  /** Frees GPU memory and listeners; the renderer cannot be used afterwards. */
  destroy(): void {
    if (this.onResize) window.removeEventListener('resize', this.onResize);
    this.app.destroy(true, { children: true, texture: true });
  }

  set reducedMotion(on: boolean) {
    this.tween.reduced = on;
  }

  /** 1 = normal, 2 = twice as fast. */
  set speed(x: number) {
    this.tween.speed = x;
  }

  get animating(): boolean {
    return this.tween.busy;
  }

  // ---------- construction ----------

  private buildStage(state: RenderState): void {
    const { app } = this;
    this.woodSprite = new TilingSprite({
      texture: this.tex.wood,
      width: app.screen.width,
      height: app.screen.height,
    });
    this.table.addChild(this.woodSprite, this.vignette);
    const sea = this.buildSea();
    const tiles = this.buildTiles();
    const tokens = this.buildTokens();
    this.tokensLayer = tokens;
    const harbors = this.buildHarbors();
    // static layers are drawn once and cached as textures
    for (const c of [sea, tiles, tokens, harbors])
      c.cacheAsTexture({ resolution: 2, antialias: true });
    if (state.exp) this.buildRaiderTrack();
    this.buildings.sortableChildren = true;
    this.world.addChild(
      sea,
      tiles,
      tokens,
      harbors,
      this.raiderLayer,
      this.roads,
      this.buildings,
      this.robberLayer,
      this.highlights,
      this.devLayer,
      this.worldFx,
    );
    app.stage.addChild(this.table, this.world, this.screenFx);
    // the stage is static (for pan/zoom), which makes Pixi hit-test every layer; only highlights take clicks
    for (const c of [this.table, this.screenFx, ...this.world.children]) {
      if (c !== this.highlights) c.eventMode = 'none';
    }

    this.robberShadow = sprite(this.tex.shadow);
    this.robberSprite = sprite(this.tex.robber);
    this.robberLayer.addChild(this.robberShadow, this.robberSprite);

    this.setupInput();
    app.ticker.add((t) => {
      if (this.highlights.children.length > 0)
        this.highlights.alpha = 0.78 + 0.22 * Math.sin(performance.now() / 260);
      void t;
    });
    this.sync(state);
    this.fit();
  }

  private buildSea(): Container {
    const { theme } = this;
    const R = theme.hexRadius;
    const F = theme.sea.frameRadius * R;
    const c = new Container();
    const g = new Graphics();
    const ring = (radius: number) =>
      Array.from({ length: 6 }, (_, i) => ({
        x: Math.cos((i * Math.PI) / 3) * radius,
        y: Math.sin((i * Math.PI) / 3) * radius,
        radius: 46,
      }));
    // wooden rim with a light top-left edge
    g.roundShape(
      ring(F + 40).map((p) => ({ ...p, x: p.x + 6, y: p.y + 9 })),
      50,
    ).fill({ color: theme.shadow.color, alpha: 0.45 });
    g.roundShape(ring(F + 40), 50).fill(theme.sea.rim);
    g.roundShape(ring(F + 34), 46).stroke({ width: 4, color: theme.sea.rimLight, alpha: 0.6 });
    const sea = new FillGradient({
      type: 'radial',
      center: { x: 0.5, y: 0.5 },
      innerRadius: 0,
      outerCenter: { x: 0.5, y: 0.5 },
      outerRadius: 0.5,
      colorStops: [
        { offset: 0, color: theme.sea.shallow },
        { offset: 0.72, color: theme.sea.shallow },
        { offset: 1, color: theme.sea.deep },
      ],
      textureSpace: 'local',
    });
    g.roundShape(ring(F), 40).fill(sea);
    g.roundShape(ring(F), 40).stroke({ width: 3, color: 0x0f3440, alpha: 0.5 });
    // painted wave crests along the frame
    const corners = ring(F - 26);
    for (let i = 0; i < 6; i++) {
      const a = corners[i] as { x: number; y: number };
      const b = corners[(i + 1) % 6] as { x: number; y: number };
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const n = Math.floor(len / 30);
      const nx = -(a.x + b.x) / 2;
      const ny = -(a.y + b.y) / 2;
      const inward = Math.atan2(ny, nx);
      for (let k = 1; k < n; k++) {
        const t = k / n;
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t;
        const r = 11;
        g.moveTo(x + Math.cos(inward - Math.PI / 2) * r, y + Math.sin(inward - Math.PI / 2) * r);
        g.arc(x, y, r, inward - Math.PI / 2, inward + Math.PI / 2);
      }
    }
    g.stroke({ width: 3, color: theme.sea.crest, alpha: 0.85, cap: 'round' });
    // loose wave strokes in open water
    const rnd = artRng(9);
    const L = this.L;
    const nearIsland = (x: number, y: number) =>
      TOPOLOGY.hexes.some((_, h) => Math.hypot(L.hex(h).x - x, L.hex(h).y - y) < R * 1.45);
    for (let i = 0; i < 70; i++) {
      const ang = rnd() * Math.PI * 2;
      const d = (0.55 + rnd() * 0.4) * F;
      const x = Math.cos(ang) * d;
      const y = Math.sin(ang) * d * 0.86;
      if (nearIsland(x, y)) continue;
      g.moveTo(x - 9, y)
        .quadraticCurveTo(x - 3, y - 5, x, y)
        .quadraticCurveTo(x + 3, y - 5, x + 9, y);
    }
    g.stroke({ width: 2, color: theme.sea.crest, alpha: 0.35, cap: 'round' });
    c.addChild(g);
    return c;
  }

  private buildTiles(): Container {
    const { theme, L } = this;
    const c = new Container();
    const beach = new Graphics();
    for (let h = 0; h < TOPOLOGY.hexes.length; h++) {
      const { x, y } = L.hex(h);
      beach
        .poly(L.hexCorners(1.3).map((v, i) => v + (i % 2 ? y : x)))
        .fill({ color: 0x8fc3c4, alpha: 0.55 });
    }
    for (let h = 0; h < TOPOLOGY.hexes.length; h++) {
      const { x, y } = L.hex(h);
      beach.poly(L.hexCorners(1.16).map((v, i) => v + (i % 2 ? y : x))).fill(theme.sea.beach);
    }
    for (let h = 0; h < TOPOLOGY.hexes.length; h++) {
      const { x, y } = L.hex(h);
      const o = theme.shadow.offset;
      beach
        .poly(L.hexCorners(0.96).map((v, i) => v + (i % 2 ? y + o * 1.3 : x + o)))
        .fill({ color: theme.shadow.color, alpha: 0.4 });
    }
    c.addChild(beach);
    this.board.hexes.forEach((hex, h) => {
      const variants = this.tex.terrain[hex.terrain];
      const s = sprite(variants[(h * 7 + 3) % variants.length] as Baked);
      const { x, y } = L.hex(h);
      s.position.set(x, y);
      s.scale.set(0.96);
      c.addChild(s);
    });
    return c;
  }

  private buildTokens(): Container {
    const c = new Container();
    this.board.hexes.forEach((hex, h) => {
      if (hex.token === null) return;
      const s = sprite(this.tex.token[hex.token] as Baked);
      const { x, y } = this.L.hex(h);
      s.position.set(x, y);
      c.addChild(s);
    });
    return c;
  }

  private buildHarbors(): Container {
    const { theme, L } = this;
    const R = theme.hexRadius;
    const c = new Container();
    const g = new Graphics();
    c.addChild(g);
    for (const hb of this.board.harbors) {
      const e = L.edge(hb.edge);
      const len = Math.hypot(e.x, e.y);
      const nx = e.x / len;
      const ny = e.y / len;
      const bx = e.x + nx * R * 0.62;
      const by = e.y + ny * R * 0.62;
      for (const p of [e.a, e.b]) {
        const sx = p.x + (bx - p.x) * 0.12;
        const sy = p.y + (by - p.y) * 0.12;
        const tx = bx + (p.x - bx) * 0.3;
        const ty = by + (p.y - by) * 0.3;
        g.moveTo(sx + 3, sy + 5)
          .lineTo(tx + 3, ty + 5)
          .stroke({ width: 8, color: theme.shadow.color, alpha: 0.3, cap: 'round' });
        g.moveTo(sx, sy).lineTo(tx, ty).stroke({ width: 8, color: 0x3e2414, cap: 'round' });
        g.moveTo(sx, sy)
          .lineTo(tx, ty)
          .stroke({ width: 5, color: theme.harbor.pier, cap: 'round' });
        for (let k = 0.2; k < 0.95; k += 0.2) {
          const qx = sx + (tx - sx) * k;
          const qy = sy + (ty - sy) * k;
          g.moveTo(qx - ny * 4, qy + nx * 4).lineTo(qx + ny * 4, qy - nx * 4);
        }
        g.stroke({ width: 1, color: 0x3e2414, alpha: 0.7 });
      }
      const r = 27;
      g.circle(bx + 4, by + 5, r).fill({ color: theme.shadow.color, alpha: 0.35 });
      g.circle(bx, by, r).fill(theme.harbor.badge).stroke({ width: 2, color: 0x9c8a66 });
      if (hb.type !== 'generic') {
        g.circle(bx, by, r - 3.5).stroke({ width: 5, color: theme.harbor.colors[hb.type] });
        g.circle(bx, by - 11, 5.5)
          .fill(theme.harbor.colors[hb.type])
          .stroke({ width: 1, color: 0x2b2118, alpha: 0.6 });
      }
      const label = new Text({
        text: hb.type === 'generic' ? '3:1' : '2:1',
        style: {
          fontFamily: theme.fontSerif,
          fontSize: 18,
          fontWeight: 'bold',
          fill: theme.harbor.ink,
        },
      });
      label.anchor.set(0.5);
      label.position.set(bx, hb.type === 'generic' ? by : by + 6);
      c.addChild(label);
    }
    return c;
  }

  // ---------- expansion: raider track and pieces ----------

  /** Spot `i` (0..7) of the raider track on the top edge of the wooden rim, sailing right to left. */
  private raiderSpot(i: number): { x: number; y: number } {
    const F = this.theme.sea.frameRadius * this.theme.hexRadius;
    const half = F * 0.44;
    return { x: half - (i * 2 * half) / 7, y: -(F + 20) * (Math.sqrt(3) / 2) };
  }

  private buildRaiderTrack(): void {
    const g = new Graphics();
    const last = 7;
    for (let i = 0; i < last; i++) {
      const a = this.raiderSpot(i);
      const b = this.raiderSpot(i + 1);
      g.moveTo(a.x - 16, a.y).lineTo(b.x + 16, b.y);
    }
    g.stroke({ width: 2, color: this.theme.sea.crest, alpha: 0.6 });
    for (let i = 0; i <= last; i++) {
      const p = this.raiderSpot(i);
      const end = i === last;
      g.circle(p.x + 2, p.y + 3, 17).fill({ color: this.theme.shadow.color, alpha: 0.3 });
      g.circle(p.x, p.y, 17)
        .fill(end ? 0xb3261e : 0xf3ead2)
        .stroke({ width: 2, color: 0x3e2414 });
      if (end) g.circle(p.x, p.y, 8).fill(0xf3ead2);
    }
    this.raiderLayer.addChild(g);
    this.shipSprite = sprite(this.tex.x.ship);
    this.shipSprite.scale.set(1.2);
    this.raiderLayer.addChild(this.shipSprite);
    this.raiderLayer.cacheAsTexture(false);
  }

  private setShip(pos: number): void {
    if (!this.shipSprite) return;
    const p = this.raiderSpot(Math.min(7, pos));
    this.shipSprite.position.set(p.x, p.y + 6);
    this.shownRaiders = pos;
  }

  private async sailShip(to: number): Promise<void> {
    if (!this.shipSprite) return;
    const from = this.raiderSpot(Math.min(7, this.shownRaiders));
    const dest = this.raiderSpot(Math.min(7, to));
    this.shownRaiders = to;
    sound.play('robber');
    await this.tween.run(
      650,
      (k) => {
        const s = this.shipSprite as Sprite;
        s.position.set(from.x + (dest.x - from.x) * k, from.y + 6 - Math.sin(k * Math.PI) * 10);
        s.rotation = Math.sin(k * Math.PI * 3) * 0.06;
      },
      easeInOutCubic,
    );
    if (this.shipSprite) this.shipSprite.rotation = 0;
  }

  private addX(b: BakedT, x: number, y: number, z: number): Sprite {
    const s = sprite(b);
    s.position.set(x, y);
    s.zIndex = z;
    this.buildings.addChild(s);
    this.xSprites.push(s);
    return s;
  }

  /** Redraws knights, walls, capitals and the caravan from `exp` (cheap: a few dozen sprites). */
  private syncExp(exp: ExpView | undefined): Map<string, Sprite> {
    for (const c of this.xSprites) c.destroy();
    this.xSprites = [];
    const out = new Map<string, Sprite>();
    this.shownExp = exp ?? null;
    if (!exp) return out;
    const { L, tex } = this;
    for (const v of exp.ramparts) {
      const p = L.vertex(v);
      const r = this.addX(tex.x.rampart, p.x, p.y + 10, p.y - 0.5);
      r.scale.set(1.25);
      out.set(`rampart:${v}`, r);
    }
    for (const [track, v] of Object.entries(exp.metropolis) as [Track, number | null][]) {
      if (v === null) continue;
      const p = L.vertex(v);
      const s = this.addX(tex.x.capital[track], p.x + 20, p.y + 4, p.y - 0.2);
      s.scale.set(1.05);
      out.set(`capital:${track}`, s);
    }
    for (const k of exp.knights) {
      const p = L.vertex(k.vertex);
      if (k.active) this.addX(tex.x.glow, p.x, p.y + 8, p.y - 0.1).scale.set(1.9);
      const s = this.addX(
        (tex.x.knight[k.owner] as BakedT[])[k.level - 1] as BakedT,
        p.x,
        p.y + 8,
        p.y,
      );
      s.scale.set(1.85);
      // an inactive knight lies down and is dimmed, so active strength reads at a glance
      if (!k.active) {
        s.rotation = -1.3;
        s.alpha = 0.9;
        s.tint = 0xc4c4c4;
        s.position.set(p.x + 14, p.y + 14);
      }
      out.set(`knight:${k.vertex}`, s);
    }
    if (exp.caravan) {
      const { x, y } = L.hex(exp.caravan.hex);
      const R = this.theme.hexRadius;
      const base = this.addX(tex.x.disc, x + R * 0.36, y + R * 0.36, y + 1);
      base.tint = (this.theme.players[exp.caravan.owner] as Theme['players'][number]).color;
      base.scale.set(1.3);
      const s = this.addX(tex.x.caravan, x + R * 0.36, y + R * 0.34, y + 2);
      s.scale.set(1.5);
      out.set('caravan', s);
    }
    return out;
  }

  /** The number tokens are cached; rebuild them when two were swapped. */
  private syncTokens(board: Board): void {
    const same = board.hexes.every((h, i) => h.token === this.board.hexes[i]?.token);
    this.board = board;
    if (same) return;
    const fresh = this.buildTokens();
    fresh.cacheAsTexture({ resolution: 2, antialias: true });
    fresh.eventMode = 'none';
    const at = this.world.getChildIndex(this.tokensLayer);
    this.tokensLayer.destroy({ children: true });
    this.world.addChildAt(fresh, at);
    this.tokensLayer = fresh;
  }

  // ---------- drawing dynamic pieces ----------

  private drawRoad(g: Graphics, e: number, seat: number): void {
    const { a, b } = this.L.edge(e);
    const p = this.theme.players[seat] as Theme['players'][number];
    const sx = a.x + (b.x - a.x) * 0.17;
    const sy = a.y + (b.y - a.y) * 0.17;
    const ex = a.x + (b.x - a.x) * 0.83;
    const ey = a.y + (b.y - a.y) * 0.83;
    const o = this.theme.shadow.offset;
    g.moveTo(sx + o, sy + o * 1.4)
      .lineTo(ex + o, ey + o * 1.4)
      .stroke({ width: 12, color: this.theme.shadow.color, alpha: 0.33, cap: 'round' });
    g.moveTo(sx, sy + 3.5)
      .lineTo(ex, ey + 3.5)
      .stroke({ width: 11, color: p.dark, cap: 'round' });
    g.moveTo(sx, sy).lineTo(ex, ey).stroke({ width: 11, color: p.color, cap: 'round' });
    // light edge on the side facing the light
    const ux = (ex - sx) / Math.hypot(ex - sx, ey - sy);
    const uy = (ey - sy) / Math.hypot(ex - sx, ey - sy);
    let nx = -uy;
    let ny = ux;
    if (nx * this.theme.light.x + ny * this.theme.light.y < 0) {
      nx = -nx;
      ny = -ny;
    }
    g.moveTo(sx + nx * 3.5, sy + ny * 3.5)
      .lineTo(ex + nx * 3.5, ey + ny * 3.5)
      .stroke({ width: 1.6, color: 0xffffff, alpha: 0.5, cap: 'round' });
    // seat pattern along the stick
    const len = Math.hypot(ex - sx, ey - sy);
    const ink = p.pattern === 'plain' ? p.dark : 0xffffff;
    for (let d = 8; d < len - 6; d += 8) {
      const x = sx + ux * d;
      const y = sy + uy * d;
      if (p.pattern === 'stripes')
        g.moveTo(x - ux * 3 - nx * 4, y - uy * 3 - ny * 4).lineTo(
          x + ux * 3 + nx * 4,
          y + uy * 3 + ny * 4,
        );
      else if (p.pattern === 'hatch') {
        g.moveTo(x - ux * 3 - nx * 4, y - uy * 3 - ny * 4).lineTo(
          x + ux * 3 + nx * 4,
          y + uy * 3 + ny * 4,
        );
        g.moveTo(x + ux * 3 - nx * 4, y + uy * 3 - ny * 4).lineTo(
          x - ux * 3 + nx * 4,
          y - uy * 3 + ny * 4,
        );
      } else if (p.pattern === 'dots') g.circle(x, y, 1.6);
    }
    if (p.pattern === 'dots') g.fill({ color: ink, alpha: 0.7 });
    else if (p.pattern !== 'plain') g.stroke({ width: 1.3, color: ink, alpha: 0.6 });
  }

  private redrawRoads(): void {
    this.roads.clear();
    this.shownEdges.forEach((owner, e) => {
      if (owner !== null) this.drawRoad(this.roads, e, owner);
    });
  }

  private placeBuilding(v: number, b: Building): Sprite {
    this.pieceSprites.get(v)?.destroy();
    const s = sprite((b.kind === 'city' ? this.tex.city : this.tex.settlement)[b.owner] as Baked);
    const { x, y } = this.L.vertex(v);
    s.position.set(x, y + 9);
    s.scale.set(1.5);
    s.zIndex = y;
    this.buildings.addChild(s);
    this.pieceSprites.set(v, s);
    return s;
  }

  private robberSpot(h: number): { x: number; y: number } {
    const { x, y } = this.L.hex(h);
    return { x: x - this.theme.hexRadius * 0.36, y: y + this.theme.hexRadius * 0.34 };
  }

  private setRobber(h: number): void {
    const p = this.robberSpot(h);
    this.robberSprite.position.set(p.x, p.y);
    this.robberShadow.position.set(p.x + 6, p.y + 2);
    this.robberShadow.scale.set(1);
    this.robberShadow.alpha = 1;
    this.shownRobber = h;
  }

  /** Draws `state` immediately, without animation. */
  sync(state: RenderState): void {
    state.vertices.forEach((b, v) => {
      const cur = this.shownVertices[v] ?? null;
      if (b === null) return;
      if (cur === null || cur.kind !== b.kind || cur.owner !== b.owner) this.placeBuilding(v, b);
    });
    this.shownVertices = state.vertices.slice();
    this.shownEdges = state.edges.slice();
    this.redrawRoads();
    if (state.robber !== this.shownRobber) this.setRobber(state.robber);
    this.syncTokens(state.board);
    this.syncExp(state.exp);
    if (state.exp) this.setShip(state.exp.raiders);
  }

  // ---------- events -> animations ----------

  /** Screen position of a board spot (used by scripted tests and the demo). */
  spotOnScreen(p: Pick): { x: number; y: number } {
    const w =
      p.kind === 'vertex'
        ? this.L.vertex(p.id)
        : p.kind === 'edge'
          ? this.L.edge(p.id)
          : this.L.hex(p.id);
    return this.screenOf(w.x, w.y);
  }

  private screenOf(x: number, y: number): { x: number; y: number } {
    const p = this.world.toGlobal({ x, y });
    return { x: p.x, y: p.y };
  }

  private anchor(who: PlayerId | 'bank'): { x: number; y: number } {
    return (
      this.opts.anchorFor?.(who) ?? {
        x: this.app.screen.width / 2,
        y: who === 'bank' ? 0 : this.app.screen.height,
      }
    );
  }

  private flyCard(
    card: Resource | 'dev' | BakedT,
    from: { x: number; y: number },
    to: { x: number; y: number },
    delay: number,
  ): Promise<void> {
    const m = this.theme.motion;
    if (this.tween.reduced) return Promise.resolve();
    const s = sprite(typeof card === 'string' ? this.tex.card[card] : card);
    s.alpha = 0;
    this.screenFx.addChild(s);
    const cx = (from.x + to.x) / 2;
    const cy = Math.min(from.y, to.y) - 110;
    return this.tween.wait(delay).then(() =>
      this.tween
        .run(
          m.card,
          (k) => {
            const u = 1 - k;
            s.position.set(
              u * u * from.x + 2 * u * k * cx + k * k * to.x,
              u * u * from.y + 2 * u * k * cy + k * k * to.y,
            );
            s.scale.set(0.7 + Math.sin(k * Math.PI) * 0.5);
            s.rotation = (1 - k) * 0.6;
            s.alpha = k < 0.1 ? k * 10 : k > 0.9 ? (1 - k) * 10 : 1;
          },
          easeInOutCubic,
        )
        .then(() => s.destroy()),
    );
  }

  private async rollDice(d1: number, d2: number, omen: OmenKey | null = null): Promise<void> {
    sound.play('dice');
    if (this.tween.reduced) return;
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const faces: BakedT[] = [...this.tex.dieFace];
    const omenFaces: BakedT[] = (
      ['sail', 'sail', 'sail', 'commerce', 'council', 'academy'] as const
    ).map((f) => this.tex.x.omen[f]);
    const spec = [
      { final: faces[d1 - 1] as BakedT, set: faces, side: omen ? -2 : -1, red: omen !== null },
      { final: faces[d2 - 1] as BakedT, set: faces, side: omen ? 0 : 1, red: false },
      ...(omen ? [{ final: this.tex.x.omen[omen], set: omenFaces, side: 2, red: false }] : []),
    ];
    const dice = spec.map((d, i) => {
      const s = sprite(this.tex.dieFace[0] as Baked);
      s.anchor.set(0.5);
      // in the expansion the first die is the red one that opens the city gates
      if (d.red) s.tint = 0xff9c8c;
      const shadow = sprite(this.tex.shadow);
      shadow.scale.set(2.2, 2);
      this.screenFx.addChild(shadow, s);
      return { s, shadow, ...d, side: d.side, seed: artRng(d1 * 7 + d2 * 13 + i) };
    });
    const size = Math.max(0.7, Math.min(1.2, Math.min(w, h) / 700));
    let lastFace = 0;
    await this.tween.run(
      this.theme.motion.dice,
      (k) => {
        const flip = k - lastFace > 0.07 && k < 0.86;
        if (flip) lastFace = k;
        for (const d of dice) {
          const tx = w / 2 + d.side * (omen ? 40 : 46) * size;
          const ty = h / 2;
          const x = tx - (1 - k) * (w * 0.45);
          const bounce = Math.abs(Math.sin(k * Math.PI * 3.2)) * (1 - k) ** 1.5 * 150 * size;
          const spin = (1 - k) ** 2 * 12 * d.side;
          d.s.position.set(x, ty - bounce);
          d.s.rotation = spin;
          d.s.scale.set(
            size * (0.75 + 0.25 * Math.abs(Math.cos(spin * 1.7))),
            size * (0.8 + 0.2 * Math.abs(Math.sin(spin))),
          );
          if (flip) d.s.texture = (d.set[Math.floor(d.seed() * 6)] as BakedT).texture;
          if (k >= 0.86) d.s.texture = d.final.texture;
          d.shadow.position.set(x + 10, ty + 30 * size);
          d.shadow.alpha = 0.5 + (1 - bounce / (150 * size)) * 0.5;
        }
      },
      linear,
    );
    for (const d of dice) {
      d.s.rotation = 0;
      d.s.texture = d.final.texture;
    }
    await this.tween.run(
      160,
      (k) => dice.forEach((d) => d.s.scale.set(size * (1.12 - 0.12 * k), size * (0.88 + 0.12 * k))),
      easeOutBack,
    );
    await this.tween.wait(450);
    await this.tween.run(220, (k) =>
      dice.forEach((d) => ((d.s.alpha = 1 - k), (d.shadow.alpha = 1 - k))),
    );
    for (const d of dice) {
      d.s.destroy();
      d.shadow.destroy();
    }
  }

  private dropIn(obj: Container): Promise<void> {
    sound.play('build');
    const y = obj.y;
    return this.tween.run(
      this.theme.motion.drop,
      (k) => {
        obj.y = y - (1 - k) * 60;
        obj.alpha = Math.min(1, k * 3);
      },
      easeOutBack,
    );
  }

  private async moveRobber(to: number): Promise<void> {
    sound.play('robber');
    const from = this.robberSpot(this.shownRobber < 0 ? to : this.shownRobber);
    const dest = this.robberSpot(to);
    this.shownRobber = to;
    await this.tween.run(
      this.theme.motion.robber,
      (k) => {
        const lift = Math.sin(k * Math.PI) * 55;
        const x = from.x + (dest.x - from.x) * k;
        const y = from.y + (dest.y - from.y) * k;
        this.robberSprite.position.set(x, y - lift);
        this.robberSprite.scale.set(1 + lift / 300);
        this.robberShadow.position.set(x + 6 + lift * 0.35, y + 2 + lift * 0.15);
        this.robberShadow.scale.set(1 + lift / 80);
        this.robberShadow.alpha = 1 - lift / 110;
      },
      easeInOutCubic,
    );
  }

  /** Hexes that produced `resource` for `player` on roll `sum` (presentation only, mirrors the board). */
  private producingHexes(
    next: RenderState,
    sum: number,
    resource: Resource,
    player: PlayerId,
  ): number[] {
    return next.board.hexes.flatMap((hex, h) =>
      hex.token === sum &&
      h !== next.robber &&
      TERRAIN_RESOURCE[hex.terrain] === resource &&
      (TOPOLOGY.hexVertices[h] as readonly number[]).some((v) => next.vertices[v]?.owner === player)
        ? [h]
        : [],
    );
  }

  /** Animates `events` (in order) and leaves the scene showing `next`. */
  async play(next: RenderState, events: readonly GameEvent[]): Promise<void> {
    const flights: Promise<void>[] = [];
    const m = this.theme.motion;
    let sum = 0;
    let lastVertex = -1;
    let stagger = 0;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i] as GameEvent;
      switch (ev.type) {
        case 'dice_rolled': {
          sum = ev.dice[0] + ev.dice[1];
          const o = events[i + 1];
          await this.rollDice(ev.dice[0], ev.dice[1], o?.type === 'omen_rolled' ? o.face : null);
          break;
        }
        case 'raiders_advanced':
          await this.sailShip(ev.position);
          break;
        case 'raiders_attack': {
          const after = events.slice(i + 1);
          const raid: RaidInfo = {
            strength: ev.strength,
            defense: ev.defense,
            defended: ev.defended,
            pillaged: after.flatMap((e) => (e.type === 'city_pillaged' ? [e.player] : [])),
            guardians: after.flatMap((e) => (e.type === 'guardian_awarded' ? [e.player] : [])),
          };
          await this.opts.onRaid?.(raid);
          // the ship goes home after the attack
          this.setShip(0);
          break;
        }
        case 'boon_drawn':
          sound.play('card');
          flights.push(
            this.flyCard(
              this.tex.x.boonCard[ev.track],
              this.anchor('bank'),
              this.anchor(ev.player),
              stagger++ * m.cardStagger,
            ),
          );
          break;
        case 'commodities_produced':
          for (let k = 0; k < Math.min(ev.amount, 4); k++)
            flights.push(
              this.flyCard(
                this.tex.x.commodityCard[ev.commodity],
                this.anchor('bank'),
                this.anchor(ev.player),
                stagger++ * m.cardStagger,
              ),
            );
          break;
        case 'knight_built':
        case 'caravan_placed':
        case 'capital_claimed':
        case 'rampart_built': {
          const shown = this.syncExp(next.exp);
          const key =
            ev.type === 'knight_built'
              ? `knight:${ev.vertex}`
              : ev.type === 'caravan_placed'
                ? 'caravan'
                : ev.type === 'capital_claimed'
                  ? `capital:${ev.track}`
                  : `rampart:${ev.vertex}`;
          const s = shown.get(key);
          if (s) await this.dropIn(s);
          break;
        }
        case 'knight_activated':
        case 'knight_promoted':
        case 'knight_moved':
        case 'knight_relocated':
        case 'knights_deactivated':
          this.syncExp(next.exp);
          break;
        case 'tokens_swapped':
          this.syncTokens(next.board);
          break;
        case 'resources_produced': {
          const hexes = this.producingHexes(next, sum, ev.resource, ev.player);
          for (let i = 0; i < ev.amount; i++) {
            const h = hexes[i % Math.max(1, hexes.length)];
            const from =
              h === undefined
                ? this.anchor('bank')
                : this.screenOf(this.L.hex(h).x, this.L.hex(h).y);
            flights.push(
              this.flyCard(ev.resource, from, this.anchor(ev.player), stagger++ * m.cardStagger),
            );
          }
          sound.play('card');
          break;
        }
        case 'setup_settlement_placed': {
          lastVertex = ev.vertex;
          const b = next.vertices[ev.vertex];
          if (b) {
            this.shownVertices[ev.vertex] = b;
            await this.dropIn(this.placeBuilding(ev.vertex, b));
          }
          break;
        }
        case 'setup_resources_granted': {
          const hexes = (TOPOLOGY.vertexHexes[lastVertex] as readonly number[] | undefined) ?? [];
          for (const h of hexes) {
            const t = next.board.hexes[h];
            const r = t ? TERRAIN_RESOURCE[t.terrain] : null;
            if (r === null) continue;
            flights.push(
              this.flyCard(
                r,
                this.screenOf(this.L.hex(h).x, this.L.hex(h).y),
                this.anchor(ev.player),
                stagger++ * m.cardStagger,
              ),
            );
          }
          break;
        }
        case 'setup_road_placed':
        case 'built': {
          const isRoad = ev.type === 'setup_road_placed' || ev.piece === 'road';
          if (isRoad) {
            const edge = ev.type === 'setup_road_placed' ? ev.edge : ev.at;
            const g = new Graphics();
            this.drawRoad(g, edge, ev.player);
            this.worldFx.addChild(g);
            await this.dropIn(g);
            g.destroy();
            this.shownEdges[edge] = ev.player;
            this.redrawRoads();
          } else if (ev.type === 'built') {
            const b = next.vertices[ev.at];
            if (b) {
              this.shownVertices[ev.at] = b;
              await this.dropIn(this.placeBuilding(ev.at, b));
            }
          }
          break;
        }
        case 'robber_moved':
          await this.moveRobber(ev.hex);
          break;
        case 'card_stolen':
          flights.push(
            this.flyCard(ev.resource ?? 'dev', this.anchor(ev.victim), this.anchor(ev.thief), 0),
          );
          break;
        case 'player_discarded':
          for (let i = 0; i < Math.min(ev.count, 6); i++)
            flights.push(
              this.flyCard('dev', this.anchor(ev.player), this.anchor('bank'), i * m.cardStagger),
            );
          break;
        case 'dev_card_bought':
          flights.push(this.flyCard('dev', this.anchor('bank'), this.anchor(ev.player), 0));
          break;
        case 'bank_traded':
          sound.play('trade');
          flights.push(this.flyCard(ev.give, this.anchor(ev.player), this.anchor('bank'), 0));
          flights.push(
            this.flyCard(ev.receive, this.anchor('bank'), this.anchor(ev.player), m.cardStagger),
          );
          break;
        case 'trade_completed':
          sound.play('trade');
          flights.push(this.flyCard('dev', this.anchor(ev.player), this.anchor(ev.partner), 0));
          flights.push(
            this.flyCard('dev', this.anchor(ev.partner), this.anchor(ev.player), m.cardStagger),
          );
          break;
        case 'monopoly_taken':
        case 'resources_gained':
          flights.push(
            this.flyCard(
              ev.type === 'monopoly_taken' ? ev.resource : 'dev',
              this.anchor('bank'),
              this.anchor(ev.player),
              0,
            ),
          );
          break;
        case 'game_won':
          sound.play('win');
          break;
        default:
          break;
      }
    }
    await Promise.all(flights);
    this.sync(next);
  }

  /** Raider position currently drawn (for tests). */
  get raidersShown(): number {
    return this.shownRaiders;
  }

  // ---------- highlights & input ----------

  /** Shows exactly `targets` as clickable highlights; an empty set clears them. */
  setHighlights(targets: Targets, onPick: ((p: Pick) => void) | null): void {
    this.highlights.removeChildren().forEach((c) => c.destroy());
    this.highlighted.clear();
    this.onPick = onPick;
    this.order = [];
    const { theme, L } = this;
    const gold = theme.highlight.color;
    const add = (g: Graphics, kind: Pick['kind'], id: number) => {
      g.eventMode = 'static';
      g.cursor = 'pointer';
      g.on('pointerover', () => g.scale.set(1.22));
      g.on('pointerout', () => g.scale.set(1));
      g.on('pointertap', () => {
        if (!this.dragged) this.onPick?.({ kind, id });
      });
      this.highlights.addChild(g);
      this.highlighted.add(`${kind}:${id}`);
      this.order.push({ kind, id });
    };
    for (const h of targets.hexes) {
      const g = new Graphics();
      const pts = L.hexCorners(0.88);
      g.poly(pts).fill({ color: gold, alpha: 0.16 }).stroke({ width: 6, color: gold, alpha: 0.95 });
      g.hitArea = new Polygon(pts);
      g.position.set(L.hex(h).x, L.hex(h).y);
      add(g, 'hex', h);
    }
    for (const e of targets.edges) {
      const { x, y, angle } = L.edge(e);
      const half = theme.hexRadius * 0.3;
      const g = new Graphics();
      g.moveTo(-half, 0)
        .lineTo(half, 0)
        .stroke({ width: 16, color: gold, alpha: 0.35, cap: 'round' });
      g.moveTo(-half, 0).lineTo(half, 0).stroke({ width: 6, color: gold, alpha: 1, cap: 'round' });
      g.hitArea = new Polygon([-half - 6, -12, half + 6, -12, half + 6, 12, -half - 6, 12]);
      g.position.set(x, y);
      g.rotation = angle;
      add(g, 'edge', e);
    }
    for (const v of targets.vertices) {
      const g = new Graphics();
      g.circle(0, 0, 19).fill({ color: gold, alpha: 0.3 });
      g.circle(0, 0, 14).stroke({ width: 5, color: gold });
      g.circle(0, 0, 4.5).fill(theme.highlight.hover);
      g.hitArea = new Circle(0, 0, 24);
      g.position.set(L.vertex(v).x, L.vertex(v).y);
      add(g, 'vertex', v);
    }
    this.highlights.alpha = 1;
    // reading order for keyboard users: top to bottom, then along the row
    const at = (p: Pick) =>
      p.kind === 'vertex' ? L.vertex(p.id) : p.kind === 'edge' ? L.edge(p.id) : L.hex(p.id);
    this.order.sort((a, b) => at(a).y - at(b).y || at(a).x - at(b).x);
    this.focusRing = new Graphics();
    this.focusRing.eventMode = 'none';
    this.highlights.addChild(this.focusRing);
    this.focusIdx = this.order.length > 0 && this.canvasFocused ? 0 : -1;
    this.drawFocus();
  }

  private get canvasFocused(): boolean {
    return document.activeElement === this.app.canvas;
  }

  private drawFocus(): void {
    const g = this.focusRing;
    g.clear();
    const p = this.order[this.focusIdx];
    if (!p || !this.canvasFocused) return;
    const w =
      p.kind === 'vertex'
        ? this.L.vertex(p.id)
        : p.kind === 'edge'
          ? this.L.edge(p.id)
          : this.L.hex(p.id);
    const r = p.kind === 'hex' ? 46 : 30;
    g.circle(w.x, w.y, r).stroke({ width: 7, color: 0x111111 });
    g.circle(w.x, w.y, r).stroke({ width: 3.5, color: 0xffffff });
  }

  private emitFocus(): void {
    const p = this.order[this.focusIdx];
    this.opts.onFocus?.(p ? { ...p, index: this.focusIdx + 1, total: this.order.length } : null);
  }

  private setupKeyboard(): void {
    const c = this.app.canvas;
    c.addEventListener('focus', () => {
      this.focusIdx = this.order.length > 0 ? 0 : -1;
      this.drawFocus();
      this.emitFocus();
    });
    c.addEventListener('blur', () => this.drawFocus());
    c.addEventListener('keydown', (e) => {
      const n = this.order.length;
      if (
        e.key === 'ArrowRight' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowUp'
      ) {
        e.preventDefault();
        if (n === 0) return;
        const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
        this.focusIdx = (this.focusIdx + step + n) % n;
        this.drawFocus();
        this.emitFocus();
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const p = this.order[this.focusIdx];
        if (p) this.onPick?.(p);
      }
    });
  }

  /** Dev check: marks every expected target and compares it with what is highlighted. */
  setDevOverlay(expected: Targets | null): DevReport | null {
    this.devLayer.removeChildren().forEach((c) => c.destroy());
    if (expected === null) return null;
    const g = new Graphics();
    const mark = (x: number, y: number) =>
      g
        .moveTo(x - 5, y - 5)
        .lineTo(x + 5, y + 5)
        .moveTo(x + 5, y - 5)
        .lineTo(x - 5, y + 5);
    const keys: string[] = [];
    for (const v of expected.vertices) {
      mark(this.L.vertex(v).x, this.L.vertex(v).y);
      keys.push(`vertex:${v}`);
    }
    for (const e of expected.edges) {
      mark(this.L.edge(e).x, this.L.edge(e).y);
      keys.push(`edge:${e}`);
    }
    for (const h of expected.hexes) {
      mark(this.L.hex(h).x, this.L.hex(h).y);
      keys.push(`hex:${h}`);
    }
    g.stroke({ width: 2.5, color: 0xff2d55 });
    this.devLayer.addChild(g);
    const want = new Set(keys);
    return {
      expected: want.size,
      highlighted: this.highlighted.size,
      missing: keys.filter((k) => !this.highlighted.has(k)),
      extra: [...this.highlighted].filter((k) => !want.has(k)),
    };
  }

  private setupInput(): void {
    this.setupKeyboard();
    const { app, world } = this;
    app.stage.eventMode = 'static';
    app.stage.hitArea = app.screen;
    const pointers = new Map<number, { x: number; y: number }>();
    let start = { x: 0, y: 0 };
    let pinch = 0;
    app.stage.on('pointerdown', (e: FederatedPointerEvent) => {
      pointers.set(e.pointerId, { x: e.global.x, y: e.global.y });
      this.dragged = false;
      start = { x: e.global.x, y: e.global.y };
      if (pointers.size === 2) {
        const [p, q] = [...pointers.values()] as [
          { x: number; y: number },
          { x: number; y: number },
        ];
        pinch = Math.hypot(p.x - q.x, p.y - q.y);
      }
    });
    app.stage.on('globalpointermove', (e: FederatedPointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const cur = { x: e.global.x, y: e.global.y };
      if (pointers.size === 1) {
        if (Math.hypot(cur.x - start.x, cur.y - start.y) > 6) this.dragged = true;
        if (this.dragged) {
          world.x += cur.x - prev.x;
          world.y += cur.y - prev.y;
          this.userView = true;
        }
      } else if (pointers.size === 2) {
        pointers.set(e.pointerId, cur);
        const [p, q] = [...pointers.values()] as [
          { x: number; y: number },
          { x: number; y: number },
        ];
        const d = Math.hypot(p.x - q.x, p.y - q.y);
        if (pinch > 0) this.zoomAt((p.x + q.x) / 2, (p.y + q.y) / 2, d / pinch);
        pinch = d;
        this.dragged = true;
      }
      pointers.set(e.pointerId, cur);
    });
    const up = (e: FederatedPointerEvent) => {
      pointers.delete(e.pointerId);
      pinch = 0;
    };
    app.stage.on('pointerup', up);
    app.stage.on('pointerupoutside', up);
    app.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015));
      },
      { passive: false },
    );
    app.canvas.addEventListener('dblclick', () => {
      this.userView = false;
      this.fit();
    });
  }

  private zoomAt(sx: number, sy: number, factor: number): void {
    const w = this.world;
    const base = this.fitScale();
    const next = Math.min(base * 3, Math.max(base * 0.8, w.scale.x * factor));
    const k = next / w.scale.x;
    w.x = sx - (sx - w.x) * k;
    w.y = sy - (sy - w.y) * k;
    w.scale.set(next);
    this.userView = true;
  }

  private fitScale(): number {
    const { width, height } = this.app.screen;
    const ins = this.opts.insets?.() ?? { top: 0, right: 0, bottom: 0, left: 0 };
    const aw = Math.max(100, width - ins.left - ins.right);
    const ah = Math.max(100, height - ins.top - ins.bottom);
    const R = this.theme.hexRadius;
    const F = this.theme.sea.frameRadius * R + 46;
    // portrait screens crop the frame and fit the island so numbers stay readable
    const content = aw / ah < 0.9 ? { w: 9.3 * R, h: 8.9 * R } : { w: 2 * F, h: Math.sqrt(3) * F };
    return Math.min(aw / content.w, ah / content.h) * 0.97;
  }

  /** Fits the board to the viewport (unless the user has panned or zoomed). */
  fit(): void {
    // Pixi's own resizeTo handler is deferred a frame; resize now so we measure the new size
    this.app.resize();
    const { width, height } = this.app.screen;
    this.woodSprite.width = width;
    this.woodSprite.height = height;
    const vg = new FillGradient({
      type: 'radial',
      center: { x: 0.5, y: 0.5 },
      innerRadius: 0,
      outerCenter: { x: 0.5, y: 0.5 },
      outerRadius: 0.75,
      colorStops: [
        { offset: 0, color: 'rgba(0,0,0,0)' },
        { offset: 0.6, color: 'rgba(0,0,0,0.05)' },
        { offset: 1, color: 'rgba(0,0,0,0.5)' },
      ],
      textureSpace: 'local',
    });
    this.vignette.clear().rect(0, 0, width, height).fill(vg);
    if (this.userView) return;
    const ins = this.opts.insets?.() ?? { top: 0, right: 0, bottom: 0, left: 0 };
    const s = this.fitScale();
    this.world.scale.set(s);
    this.world.position.set(
      ins.left + (width - ins.left - ins.right) / 2,
      ins.top + (height - ins.top - ins.bottom) / 2,
    );
  }

  /** Mean frame time and slow-frame share over the next `ms` milliseconds. */
  measure(
    ms: number,
  ): Promise<{ frames: number; over16_7: number; over25: number; avg: number; p95: number }> {
    return new Promise((resolve) => {
      const times: number[] = [];
      let last = performance.now();
      const end = last + ms;
      const tick = () => {
        const now = performance.now();
        times.push(now - last);
        last = now;
        if (now < end) requestAnimationFrame(tick);
        else {
          const sorted = [...times].sort((a, b) => a - b);
          resolve({
            frames: times.length,
            over16_7: times.filter((t) => t > 16.7).length / times.length,
            over25: times.filter((t) => t > 25).length / times.length,
            avg: times.reduce((a, b) => a + b, 0) / times.length,
            p95: sorted[Math.floor(sorted.length * 0.95)] ?? 0,
          });
        }
      };
      requestAnimationFrame(tick);
    });
  }

  /** Unused-pattern guard so tree-shaking keeps the helper exported for the HUD swatches. */
  static readonly patternRect = patternRect;
  static readonly ease = { easeOutCubic };
}
