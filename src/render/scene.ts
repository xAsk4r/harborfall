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
  boardMap,
  topologyFor,
  type Board,
  type Building,
  type GameEvent,
  type Knight,
  type PlayerId,
  type Resource,
  type Topology,
  type Track,
} from '../engine';
import type { Baked as BakedT } from './textures';
import { Ambient } from './ambient';
import { bouncePose, DROP_HIT, dropPose, linear, Tweener } from './fx';
import { layIsland } from './opening';
import { Juice, type Point } from './juice';
import { artRng, createLayout, type Layout } from './layout';
import { dealStep, momentOf, type Moment } from './moment';
import { seatMarks, SeaLayer, type SeaRender } from './seaLayer';
import { sound } from './sound';
import { growOf, knockOf, marchOf, type SoundId } from './sounds';
import type { OmenKey } from './expansionArt';
import { DIE_SIZE, buildTextures, patternRect, type Baked, type TextureSet } from './textures';
import { DEFAULT_THEME, GAME_SEATS, type Theme } from './theme';

const WHITE = DEFAULT_THEME.fx.white;
/** An island of more hexes than this belongs to a table of five or six. */
const LARGE = 24;
/** Radius of a harbor's sign. */
const SIGN = 39;

/** The only state the renderer reads: public board facts (works for GameState and PlayerView). */
export interface RenderState {
  readonly board: Board;
  readonly vertices: readonly (Building | null)[];
  readonly edges: readonly (PlayerId | null)[];
  readonly robber: number;
  /** Expansion pieces (public facts only); absent in base games. */
  readonly exp?: ExpView;
  /** Seafaring facts (public only); absent when the module is off. */
  readonly sea?: SeaRender;
  /** The dice of this turn; null before the roll. */
  readonly lastRoll?: readonly [number, number] | null;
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
  /** A finger tap chose a spot too small to act on at once (null: the choice was dropped). */
  readonly onArm?: (p: Pick | null) => void;
  /** The user moved the camera away from the fitted view, or it was fitted again. */
  readonly onView?: (moved: boolean) => void;
  /** Plays the raider attack moment (DOM overlay); the board waits for it. */
  readonly onRaid?: (raid: RaidInfo) => Promise<void>;
  /** A beat of the playback the HUD may answer. Never waited for. */
  readonly onMoment?: (m: Moment) => void;
  /** How many seats have pieces here; computer games have four. */
  readonly seats?: number;
  /** People sit around the board and read it from every side. */
  readonly round?: boolean;
  /** This seat is played by the computer: what it does is heard more softly. */
  readonly quiet?: (p: PlayerId) => boolean;
  /** Whoever throws sits across the table: the dice come from there and face them. */
  readonly turned?: () => boolean;
  /**
   * Takes over the dice where they came to rest on the page, first die first, and answers with their
   * way to the place where they stay: 0 is here, 1 is there. Null when they have no such place.
   */
  readonly carryDice?: (from: readonly RestingDie[]) => ((k: number) => void) | null;
  /** Where on the canvas the dice come to rest; the middle when left out. */
  readonly diceSpot?: () => Point;
}

export interface RestingDie extends Point {
  /** Width of the drawing in pixels of the page. */
  readonly size: number;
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
  s.scale.set(b.scale);
  return s;
};

const PIECE_SOUNDS = {
  knight_built: 'knight',
  caravan_placed: 'settlement',
  capital_claimed: 'capital',
  rampart_built: 'wall',
} as const satisfies Readonly<Record<string, SoundId>>;

/** Pixi scene for the board. Holds no game rules: it draws state and animates events. */
export class BoardRenderer {
  readonly app: Application;
  private readonly theme: Theme;
  private readonly topo: Topology;
  private readonly L: Layout;
  private readonly sea: SeaLayer | null;
  /** Hexes that start unexplored and what they turned out to be: redrawn on every reveal. */
  private zone = new Container();
  private readonly tex: TextureSet;
  private readonly tween: Tweener;
  private readonly juice: Juice;
  /** Event batches being played; a tap on the board hurries them along. */
  private playing = 0;
  private readonly opts: RendererOptions;

  private readonly table = new Container();
  private readonly world = new Container();
  private readonly roads = new Graphics();
  /** Hexes that light up when they produce: over the numbers, under every piece. */
  private readonly glowLayer = new Container();
  private readonly buildings = new Container();
  private readonly robberLayer = new Container();
  private readonly highlights = new Container();
  /** Land that may be chosen: marked under the numbers and pieces, so nothing on it is painted over. */
  private readonly lands = new Container();
  private readonly devLayer = new Container();
  private readonly worldFx = new Container();
  private tilesLayer = new Container();
  private tokensLayer = new Container();
  private readonly signs: { readonly root: Container; readonly label: Text }[] = [];
  /** World scale the numbers and signs were last sized for. */
  private labelZoom = 0;
  private xSprites: Container[] = [];
  private shownRaiders = 0;
  private shownExp: ExpView | null = null;
  private readonly screenFx = new Container();
  /** The last roll on the land itself: what paid is lit, the rest steps back. */
  private readonly rolled = new Graphics();
  private rolledSum = 0;
  /** Takes the dice off the map, where they lie until someone says so. */
  private lying: (() => Promise<void>) | null = null;
  private harborLayer!: Container;
  private waterSprite!: TilingSprite;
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
  /** The spot a finger chose, waiting for a second tap or the confirm button. */
  private armed: Pick | null = null;
  private armRing = new Graphics();

  private constructor(
    app: Application,
    state: RenderState,
    opts: RendererOptions,
    tex: TextureSet,
  ) {
    this.app = app;
    this.opts = opts;
    this.theme = opts.theme ?? DEFAULT_THEME;
    this.topo = topologyFor(state.board);
    this.L = createLayout(this.theme.hexRadius, this.topo);
    this.board = state.board;
    this.tex = tex;
    this.tween = new Tweener(app.ticker, opts.reducedMotion ?? false);
    this.juice = new Juice(app.ticker, this.tween, tex.fx, this.world);
    const map = boardMap(state.board);
    this.sea =
      tex.sea && map
        ? new SeaLayer(map, this.L, this.theme, tex.sea, this.tween, this.buildings, this.worldFx)
        : null;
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
      background: (opts.theme ?? DEFAULT_THEME).sea.water,
    });
    host.appendChild(app.canvas);
    app.canvas.tabIndex = 0;
    app.canvas.setAttribute('role', 'application');
    if (opts.label) app.canvas.setAttribute('aria-label', opts.label);
    const theme = opts.theme ?? DEFAULT_THEME;
    if (opts.round) app.ticker.maxFPS = 1000 / theme.motion.ms.frame;
    const tex = await buildTextures(app.renderer, theme, {
      expansion: state.exp !== undefined,
      sea: state.sea !== undefined,
      seats: opts.seats ?? GAME_SEATS,
      underline: opts.round ?? false,
    });
    const r = new BoardRenderer(app, state, opts, tex);
    r.onResize = () => {
      // dice that lie on the canvas would stay behind
      void r.sendDiceHome();
      r.fit();
    };
    window.addEventListener('resize', r.onResize);
    return r;
  }

  private onResize: (() => void) | null = null;

  /** Frees GPU memory and listeners; the renderer cannot be used afterwards. */
  destroy(): void {
    if (this.onResize) window.removeEventListener('resize', this.onResize);
    this.app.destroy(true, { children: true, texture: true });
  }

  get reducedMotion(): boolean {
    return this.tween.reduced;
  }
  set reducedMotion(on: boolean) {
    this.tween.reduced = on;
  }

  /** 1 = normal, 2 = twice as fast. */
  set speed(x: number) {
    this.tween.speed = x;
    this.hurrySounds();
  }

  /** Sounds go as fast as what they belong to. */
  private hurrySounds(): void {
    sound.pace = this.tween.speed * this.tween.rush;
  }

  get animating(): boolean {
    return this.tween.busy;
  }

  // ---------- construction ----------

  private buildStage(state: RenderState): void {
    const { app } = this;
    this.waterSprite = new TilingSprite({
      texture: this.tex.water,
      width: app.screen.width,
      height: app.screen.height,
    });
    this.table.addChild(this.waterSprite, this.vignette);
    const sea = this.buildSea();
    const tiles = this.buildTiles(this.staticHexes);
    const tokens = this.buildTokens();
    this.tilesLayer = tiles;
    this.tokensLayer = tokens;
    const harbors = this.buildHarbors();
    this.harborLayer = harbors;
    // static layers are drawn once and cached as textures
    // the sea grid is large and only thin lines, so it is cached at 1x
    sea.cacheAsTexture({ resolution: 1, antialias: true });
    // a sea map is four times the island and usually shown small: its tiles, signs and numbers are
    // few enough to draw live from mipmapped art, which a cached copy would shrink without
    if (!this.sea)
      for (const c of [tiles, tokens, harbors])
        c.cacheAsTexture({ resolution: 2, antialias: true });
    this.zone = this.buildZone();
    this.buildings.sortableChildren = true;
    this.world.addChild(
      sea,
      tiles,
      this.zone,
      this.rolled,
      this.lands,
      tokens,
      harbors,
      ...(this.sea ? [this.sea.markers, this.sea.lanes] : []),
      this.glowLayer,
      this.roads,
      this.buildings,
      ...(this.sea ? [this.sea.pirateLayer] : []),
      this.robberLayer,
      this.highlights,
      this.devLayer,
      this.worldFx,
    );
    app.stage.addChild(this.table, this.world, this.screenFx);
    // the stage is static (for pan/zoom), which makes Pixi hit-test every layer; only marks take clicks
    for (const c of [this.table, this.screenFx, ...this.world.children]) {
      if (c !== this.highlights && c !== this.lands) c.eventMode = 'none';
    }

    this.robberShadow = sprite(this.tex.shadow);
    this.robberSprite = sprite(this.tex.robber);
    this.robberShadow.scale.set(1.4);
    this.robberLayer.addChild(this.robberShadow, this.robberSprite);

    new Ambient(app, this.waterSprite, this.table, this.screenFx, this.tex.fx, this.juice);
    this.setupInput();
    app.ticker.add((t) => {
      this.scaleLabels();
      if (this.highlights.children.length > 0)
        this.lands.alpha = this.highlights.alpha =
          0.88 + 0.12 * Math.sin((performance.now() * Math.PI) / this.theme.motion.ms.breathe);
      void t;
    });
    this.sync(state);
    this.fit();
  }

  /** Faint hex cells of open water around the island. */
  private buildSea(): Container {
    const { theme, L } = this;
    const c = new Container();
    const g = new Graphics();
    if (this.sea) {
      this.drawOpenSea(g);
      c.addChild(g);
      return c;
    }
    const land = new Set(this.topo.hexes.map((h) => `${h.q},${h.r}`));
    const RING = 7;
    for (let q = -RING; q <= RING; q++) {
      for (let r = -RING; r <= RING; r++) {
        const dist = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
        if (dist > RING || land.has(`${q},${r}`)) continue;
        const { x, y } = L.axial(q, r);
        g.poly(L.hexCorners(1).map((v, i) => v + (i % 2 ? y : x)));
        g.stroke({ width: 2, color: theme.sea.grid, alpha: Math.max(0.08, 0.5 - dist * 0.06) });
      }
    }
    c.addChild(g);
    return c;
  }

  /** Faint cells that fade away around a sea map, and a line that shows where the map ends. */
  private drawOpenSea(g: Graphics): void {
    const { theme, L, topo } = this;
    const on = new Set(topo.hexes.map((h) => `${h.q},${h.r}`));
    let ring = topo.hexes.map((h) => ({ q: h.q, r: h.r }));
    for (let d = 1; d <= 3; d++) {
      const next: { q: number; r: number }[] = [];
      for (const h of ring)
        for (const [dq, dr] of [
          [1, 0],
          [0, 1],
          [-1, 1],
          [-1, 0],
          [0, -1],
          [1, -1],
        ] as const) {
          const n = { q: h.q + dq, r: h.r + dr };
          if (on.has(`${n.q},${n.r}`)) continue;
          on.add(`${n.q},${n.r}`);
          next.push(n);
          const { x, y } = L.axial(n.q, n.r);
          g.poly(L.hexCorners(1).map((v, i) => v + (i % 2 ? y : x))).stroke({
            width: 2,
            color: theme.sea.grid,
            alpha: 0.34 - d * 0.09,
          });
        }
      ring = next;
    }
    for (const e of topo.coastRing) {
      const { a, b } = L.edge(e);
      g.moveTo(a.x, a.y).lineTo(b.x, b.y);
    }
    g.stroke({ width: 9, color: theme.sea.surf, alpha: 0.5, cap: 'round', join: 'round' });
  }

  /** Hexes whose picture never changes: all of them, unless the map has unexplored ones. */
  private get staticHexes(): number[] {
    const hidden = new Set(this.hiddenAtStart);
    return this.board.hexes.flatMap((_, h) => (hidden.has(h) ? [] : [h]));
  }

  private get hiddenAtStart(): readonly number[] {
    return boardMap(this.board)?.hidden ?? [];
  }

  /** Every unexplored or explored hex of the fog zone, as it is known now. */
  private buildZone(): Container {
    const c =
      this.hiddenAtStart.length === 0 ? new Container() : this.buildTiles(this.hiddenAtStart);
    c.eventMode = 'none';
    return c;
  }

  private redrawZone(): void {
    const at = this.world.getChildIndex(this.zone);
    this.zone.destroy({ children: true });
    this.zone = this.buildZone();
    this.world.addChildAt(this.zone, at);
  }

  /**
   * Three rare painted hexes on open water: far from land, the fog and the pirate's first spot, and
   * the same ones in every game on the map.
   */
  private decorationAt(): Map<number, Baked> {
    const out = new Map<number, Baked>();
    const map = boardMap(this.board);
    const art = this.tex.sea?.decorations ?? [];
    if (!map || art.length === 0) return out;
    const calm = map.tiles.flatMap((t, h) =>
      t.terrain === 'sea' &&
      h !== map.pirate &&
      (this.topo.hexNeighbors[h] as readonly number[]).every((n) => map.tiles[n]?.terrain === 'sea')
        ? [h]
        : [],
    );
    art.forEach((b, i) => {
      const h = calm[Math.floor(((i + 0.5) * calm.length) / art.length)];
      if (h !== undefined) out.set(h, b);
    });
    return out;
  }

  /** Sea and fog cells under everything else; land gets its beach on top of them. */
  private seaTiles(hexes: readonly number[]): Container {
    const c = new Container();
    const grid = new Graphics();
    const deco = this.decorationAt();
    for (const h of hexes) {
      const t = this.board.hexes[h]?.terrain;
      if (t !== 'sea' && t !== 'unknown') continue;
      const { x, y } = this.L.hex(h);
      const art = this.tex.terrain[t];
      const s = sprite(deco.get(h) ?? (art[h % art.length] as Baked));
      // mirrored on every other hex, so the waves do not line up in rows
      if (!deco.has(h) && (h * 7) % 3 === 0) s.scale.x *= -1;
      // a turned mist tile fits the same hex and hides the repetition of the one picture
      if (t === 'unknown' && h % 2 === 0) s.scale.y *= -1;
      // the map lies in the same sea as everything around it: its waves only show a little
      s.alpha = deco.has(h) ? 0.9 : t === 'sea' ? 0.4 : 1;
      s.position.set(x, y);
      c.addChild(s);
      grid.poly(this.L.hexCorners(1).map((v, i) => v + (i % 2 ? y : x)));
    }
    grid.stroke({ width: 2.5, color: this.theme.sea.grid, alpha: 0.6 });
    c.addChild(grid);
    return c;
  }

  private isLand(h: number): boolean {
    const t = this.board.hexes[h]?.terrain;
    return t !== 'sea' && t !== 'unknown';
  }

  private buildTiles(hexes: readonly number[]): Container {
    const { theme, L } = this;
    const c = new Container();
    if (this.sea) c.addChild(this.seaTiles(hexes));
    const land = hexes.filter((h) => this.isLand(h));
    const beach = new Graphics();
    for (const h of land) {
      const { x, y } = L.hex(h);
      beach
        .poly(L.hexCorners(1.3).map((v, i) => v + (i % 2 ? y : x)))
        .fill({ color: theme.sea.surf, alpha: 0.55 });
    }
    for (const h of land) {
      const { x, y } = L.hex(h);
      beach.poly(L.hexCorners(1.16).map((v, i) => v + (i % 2 ? y : x))).fill(theme.sea.beach);
    }
    for (const h of land) {
      const { x, y } = L.hex(h);
      const o = theme.shadow.offset;
      beach
        .poly(L.hexCorners(0.96).map((v, i) => v + (i % 2 ? y + o * 1.3 : x + o)))
        .fill({ color: theme.shadow.color, alpha: 0.4 });
    }
    c.addChild(beach);
    land.forEach((h) => {
      const variants = this.tex.terrain[(this.board.hexes[h] as Board['hexes'][number]).terrain];
      const s = sprite(variants[(h * 7 + 3) % variants.length] as Baked);
      const { x, y } = L.hex(h);
      s.position.set(x, y);
      c.addChild(s);
    });
    // sandy rim between neighbouring tiles
    const rim = new Graphics();
    for (const h of land) {
      const { x, y } = L.hex(h);
      rim.poly(L.hexCorners(0.975).map((v, i) => v + (i % 2 ? y : x)));
    }
    rim.stroke({ width: 6, color: theme.sea.beach, join: 'round' });
    c.addChild(rim);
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
    const c = new Container();
    const g = new Graphics();
    c.addChild(g);
    for (const hb of this.board.harbors) {
      const e = L.edge(hb.edge);
      const { x: bx, y: by } = this.signSpot(hb.edge);
      for (const p of [e.a, e.b]) {
        const tx = bx + (p.x - e.x) * 0.3;
        const ty = by + (p.y - e.y) * 0.3;
        for (const [width, color] of [
          [15, theme.harbor.ink],
          [9.5, theme.harbor.pier],
        ] as const)
          g.moveTo(p.x, p.y).lineTo(tx, ty).stroke({ width, color, cap: 'round' });
      }
      c.addChild(this.harborSign(hb.type, bx, by));
    }
    return c;
  }

  /** Where a harbor's sign stands: straight out to sea from its own land. */
  private signSpot(edge: number): Point {
    const land = (this.topo.edgeHexes[edge] as readonly number[]).find((h) => this.isLand(h));
    const { x, y } = this.L.edge(edge);
    const out = this.L.outward(edge, land ?? 0);
    const far = this.theme.hexRadius * 0.62;
    return { x: x + out.x * far, y: y + out.y * far };
  }

  /** A round sign: what is traded (icon) over the rate, as on the drawn island of table mode. */
  private harborSign(type: Board['harbors'][number]['type'], x: number, y: number): Container {
    const { theme } = this;
    const sign = new Container({ position: { x, y } });
    const icon = type === 'generic' ? undefined : this.tex.harborIcon[type];
    const g = new Graphics();
    sign.addChild(g);
    g.circle(4, 6, SIGN).fill({ color: theme.shadow.color, alpha: 0.42 });
    g.circle(0, 0, SIGN).fill(theme.harbor.badge).stroke({ width: 5, color: theme.harbor.rim });
    if (type !== 'generic') {
      if (icon) {
        const s = new Sprite(icon);
        s.anchor.set(0.5);
        s.width = s.height = 38;
        s.position.set(0, -15);
        sign.addChild(s);
      } else
        g.circle(0, -14, 12)
          .fill(theme.harbor.colors[type])
          .stroke({ width: 2, color: theme.harbor.ink });
    }
    const label = new Text({
      text: type === 'generic' ? '3:1' : '2:1',
      style: {
        fontFamily: theme.type.reading,
        fontSize: type === 'generic' ? 31 : 25,
        fontWeight: '800',
        fill: theme.harbor.ink,
      },
    });
    label.anchor.set(0.5);
    label.position.set(0, type === 'generic' ? 1 : 19);
    sign.addChild(label);
    this.signs.push({ root: sign, label });
    return sign;
  }

  /** A whole sea map is shown small: its numbers and harbor signs grow a little to stay readable. */
  private scaleLabels(): void {
    const zoom = this.world.scale.x;
    if (zoom === this.labelZoom) return;
    this.labelZoom = zoom;
    if (!this.sea) {
      // the island on a phone: only its signs are too small, and they are part of a cached picture.
      // The large island of a big table is drawn smaller still, numbers and all
      const phone = this.app.screen.width <= 700;
      const large = phone && this.topo.hexes.length > LARGE;
      const grown = large ? 1.35 : phone ? 1.28 : 1;
      if (this.signs[0]?.root.scale.x === grown) return;
      for (const { root } of this.signs) root.scale.set(grown);
      this.harborLayer.updateCacheTexture();
      if (this.topo.hexes.length <= LARGE) return;
      for (const s of this.tokensLayer.children)
        s.scale.set((large ? 1.2 : 1) * (this.tex.token[6] as Baked).scale);
      this.tokensLayer.updateCacheTexture();
      return;
    }
    const k = Math.min(1.5, Math.max(1, 0.5 / zoom));
    // lettering is rasterised near its size on screen, or its thin strokes break up
    const res = Math.min(
      2,
      Math.max(0.5, Math.ceil(zoom * k * this.app.renderer.resolution * 4) / 4),
    );
    for (const { root, label } of this.signs) {
      root.scale.set(k);
      if (label.resolution !== res) label.resolution = res;
    }
    for (const s of this.tokensLayer.children) s.scale.set(k * (this.tex.token[6] as Baked).scale);
  }

  // ---------- expansion pieces ----------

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
      out.set(`rampart:${v}`, r);
    }
    for (const [track, v] of Object.entries(exp.metropolis) as [Track, number | null][]) {
      if (v === null) continue;
      const p = L.vertex(v);
      const s = this.addX(tex.x.capital[track], p.x + 26, p.y + 2, p.y + 0.2);
      out.set(`capital:${track}`, s);
    }
    for (const k of exp.knights) {
      const p = L.vertex(k.vertex);
      if (k.active) this.addX(tex.x.glow, p.x, p.y + 8, p.y - 0.1);
      const off = k.active ? undefined : tex.x.knightOff[k.owner]?.[k.level - 1];
      const s = this.addX(
        off ?? ((tex.x.knight[k.owner] as BakedT[])[k.level - 1] as BakedT),
        p.x,
        p.y + 8,
        p.y,
      );
      // code-drawn knights have no inactive art: they lie down, dimmed
      if (!k.active && !off) {
        s.rotation = -1.3;
        s.alpha = 0.9;
        s.tint = this.theme.fx.asleep;
        s.position.set(p.x + 14, p.y + 14);
      }
      out.set(`knight:${k.vertex}`, s);
    }
    if (exp.caravan) {
      const { x, y } = L.hex(exp.caravan.hex);
      const R = this.theme.hexRadius;
      const base = this.addX(tex.x.disc, x + R * 0.36, y + R * 0.36, y + 1);
      base.tint = (this.theme.players[exp.caravan.owner] as Theme['players'][number]).color;
      const s = this.addX(tex.x.caravan, x + R * 0.36, y + R * 0.34, y + 2);
      out.set('caravan', s);
    }
    return out;
  }

  /** Numbers and explored hexes are drawn once; redo them when two were swapped or fog lifted. */
  private syncTokens(board: Board): void {
    const old = this.board.hexes;
    const same = board.hexes.every((h, i) => h.token === old[i]?.token);
    const known = board.hexes.every((h, i) => h.terrain === old[i]?.terrain);
    this.board = board;
    if (!known) this.redrawZone();
    if (same) return;
    const fresh = this.buildTokens();
    if (!this.sea) fresh.cacheAsTexture({ resolution: 2, antialias: true });
    fresh.eventMode = 'none';
    const at = this.world.getChildIndex(this.tokensLayer);
    this.tokensLayer.destroy({ children: true });
    this.world.addChildAt(fresh, at);
    this.tokensLayer = fresh;
    this.labelZoom = 0;
  }

  // ---------- drawing dynamic pieces ----------

  private drawRoad(g: Graphics, e: number, seat: number): void {
    const { theme } = this;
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
      .stroke({ width: 17, color: theme.sea.crest, cap: 'round' });
    g.moveTo(sx, sy + 3.5)
      .lineTo(ex, ey + 3.5)
      .stroke({ width: 14, color: theme.token.ink, cap: 'round' });
    g.moveTo(sx, sy + 3.5)
      .lineTo(ex, ey + 3.5)
      .stroke({ width: 11, color: p.dark, cap: 'round' });
    g.moveTo(sx, sy).lineTo(ex, ey).stroke({ width: 11, color: p.color, cap: 'round' });
    // wood grain
    for (const off of [-2.2, 1.8]) {
      g.moveTo(sx, sy + off)
        .lineTo(ex, ey + off)
        .stroke({ width: 1, color: p.dark, alpha: 0.55, cap: 'round' });
    }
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
      .stroke({ width: 1.6, color: WHITE, alpha: 0.5, cap: 'round' });
    seatMarks(g, p, sx, sy, ex, ey);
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
    s.position.set(x, y + 10);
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
    this.robberShadow.scale.set(1.4);
    this.robberShadow.alpha = 1;
    this.shownRobber = h;
  }

  /** Draws `state` immediately, without animation. */
  sync(state: RenderState): void {
    state.vertices.forEach((b, v) => {
      const cur = this.shownVertices[v] ?? null;
      if (b === null) {
        // taken back, or corrected away
        this.pieceSprites.get(v)?.destroy();
        this.pieceSprites.delete(v);
        return;
      }
      if (cur === null || cur.kind !== b.kind || cur.owner !== b.owner) this.placeBuilding(v, b);
    });
    this.shownVertices = state.vertices.slice();
    this.shownEdges = state.edges.slice();
    this.redrawRoads();
    if (state.robber !== this.shownRobber) this.setRobber(state.robber);
    this.syncTokens(state.board);
    if (state.lastRoll !== undefined)
      this.lightRoll((state.lastRoll?.[0] ?? 0) + (state.lastRoll?.[1] ?? 0), state.robber);
    this.syncExp(state.exp);
    if (state.sea) this.sea?.sync(state.sea);
    if (state.exp) this.shownRaiders = state.exp.raiders;
  }

  // ---------- events -> animations ----------

  /** Screen position of a board spot (used by scripted tests and the demo). */
  spotOnScreen(p: Pick): { x: number; y: number } {
    const w = this.at(p);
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

  /** A card face for the screen: the baked card, with the painted resource on it when there is one. */
  private cardFace(card: Resource | 'dev' | BakedT): Container {
    const c = new Container();
    c.addChild(sprite(typeof card === 'string' ? this.tex.card[card] : card));
    const icon = typeof card === 'string' && card !== 'dev' ? this.tex.harborIcon[card] : undefined;
    if (icon) {
      const s = new Sprite(icon);
      s.anchor.set(0.5);
      s.width = s.height = 20;
      c.addChild(s);
    }
    return c;
  }

  private flyCard(
    card: Resource | 'dev' | BakedT,
    from: Point,
    to: Point,
    delay: number,
    who?: PlayerId | 'bank',
  ): Promise<void> {
    const m = this.theme.motion;
    if (this.tween.reduced) return Promise.resolve();
    const s = this.cardFace(card);
    s.alpha = 0;
    this.screenFx.addChild(s);
    const cx = (from.x + to.x) / 2;
    const cy = Math.min(from.y, to.y) - m.go.arc;
    const gold = this.theme.highlight.color;
    let puff = 0;
    return this.tween.wait(delay).then(() =>
      this.tween
        .run(
          m.ms.card,
          (t) => {
            const k = m.ease.glide(t);
            const u = 1 - k;
            s.position.set(
              u * u * from.x + 2 * u * k * cx + k * k * to.x,
              u * u * from.y + 2 * u * k * cy + k * k * to.y,
            );
            // jumps out of the board, grows at the top of the arc, lands small in the hand
            s.scale.set(Math.min(1, 0.3 + t * 5) * (0.8 + Math.sin(k * Math.PI) * 0.75));
            s.rotation = (1 - k) * 0.6;
            s.alpha = t < 0.1 ? t * 10 : t > 0.92 ? (1 - t) * 12.5 : 1;
            if (t - puff < 0.09 || t > 0.9) return;
            puff = t;
            this.juice.burst(this.screenFx, s.position, {
              shape: 'spark',
              n: 1,
              colors: [gold],
              speed: 14,
              size: 6,
              life: m.ms.spark,
              gravity: 60,
              area: 8,
            });
          },
          linear,
        )
        .then(() => {
          s.destroy({ children: true });
          this.juice.burst(this.screenFx, to, {
            shape: 'spark',
            n: 5,
            colors: [gold, WHITE],
            speed: 150,
            size: 7,
            life: m.ms.spark,
          });
          if (who !== undefined) this.moment({ kind: 'arrive', who });
        }),
    );
  }

  private moment(m: Moment): void {
    this.opts.onMoment?.(m);
  }

  private async rollDice(d1: number, d2: number, omen: OmenKey | null = null): Promise<void> {
    const told: SoundId = d1 + d2 === 7 ? 'seven' : 'total';
    if (this.tween.reduced) return sound.play(told);
    sound.play('dice');
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    // a throw made while the last dice still lie there picks them up
    void this.sendDiceHome();
    const faces: BakedT[] = [...this.tex.dieFace];
    // in the expansion the first die is the red one that opens the city gates
    const first: BakedT[] = omen ? [...this.tex.dieRed] : faces;
    const { carryDice } = this.opts;
    // the page is read from the right: dice that go to their place there never cross on the way
    const way = carryDice ? -1 : 1;
    const omenFaces: BakedT[] = (
      ['sail', 'sail', 'sail', 'commerce', 'council', 'academy'] as const
    ).map((f) => this.tex.x.omen[f]);
    const spec = [
      { final: first[d1 - 1] as BakedT, set: first, side: way * (omen ? -2 : -1) },
      { final: faces[d2 - 1] as BakedT, set: faces, side: omen ? 0 : way },
      ...(omen ? [{ final: this.tex.x.omen[omen], set: omenFaces, side: way * 2 }] : []),
    ];
    // one pot for all of it: turned about the middle, it comes from the other side of the table
    const pot = new Container({ position: { x: w / 2, y: h / 2 }, pivot: { x: w / 2, y: h / 2 } });
    const turned = this.opts.turned?.() ?? false;
    if (turned) pot.rotation = Math.PI;
    this.screenFx.addChild(pot);
    const dice = spec.map((d, i) => {
      const s = sprite(d.set[0] as Baked);
      s.anchor.set(0.5);
      const shadow = sprite(this.tex.shadow);
      shadow.scale.set(2.2, 2);
      pot.addChild(shadow, s);
      return { s, shadow, ...d, side: d.side, seed: artRng(d1 * 7 + d2 * 13 + i) };
    });
    const size = this.diceSize();
    const spot = this.opts.diceSpot?.() ?? { x: w / 2, y: h / 2 };
    // where they rest, as the pot sees it
    const rest = turned ? { x: w - spot.x, y: h - spot.y } : spot;
    const { ms, ease, go } = this.theme.motion;
    let lastFace = 0;
    let hits = 0;
    this.moment({ kind: 'roll' });
    await this.tween.run(
      ms.dice,
      (k) => {
        const flip = k - lastFace > 0.07 && k < 0.86;
        if (flip) lastFace = k;
        const pose = bouncePose(k);
        const lift = pose.height * go.toss * size;
        const run = ease.arrive(k);
        // flattens for a moment after each contact, stretches while it is fast
        const press = pose.hits > 0 ? Math.max(0, 1 - pose.height * 5) * (1 - k) * 0.5 : 0;
        for (const d of dice) {
          const tx = rest.x + d.side * (omen ? 40 : 46) * size;
          const ty = rest.y;
          const x = tx - (1 - run) * (w * 0.45);
          const spin = (1 - run) * 11 * (d.side < 0 ? -1 : 1);
          d.s.position.set(x, ty - lift);
          d.s.rotation = spin;
          d.s.scale.set(size * (1 + press), size * (1 - press));
          if (flip) d.s.texture = (d.set[Math.floor(d.seed() * 6)] as BakedT).texture;
          if (k >= 0.86) d.s.texture = d.final.texture;
          d.shadow.position.set(x + 10, ty + 30 * size);
          d.shadow.alpha = 1 - 0.6 * pose.height;
          if (pose.hits > hits)
            this.juice.burst(
              this.screenFx,
              turned ? { x: w - x, y: h - ty } : { x, y: ty + 28 * size },
              {
                shape: 'mote',
                n: pose.hits === 1 ? 9 : 5,
                colors: [this.theme.sea.beach, WHITE],
                speed: 170 / pose.hits,
                size: 13,
                life: ms.puff,
                flat: 0.4,
                alpha: 0.7,
              },
            );
        }
        if (pose.hits > hits) {
          if (hits === 0) this.juice.thud(this.theme.motion.go.dipDice);
          hits = pose.hits;
          sound.play(knockOf(hits));
        }
      },
      linear,
    );
    for (const d of dice) {
      d.s.rotation = 0;
      d.s.texture = d.final.texture;
    }
    this.moment({ kind: 'landed' });
    sound.play(told);
    const up = turned ? -1 : 1;
    const total = this.diceTotal(d1 + d2, { x: spot.x, y: spot.y - up * 78 * size }, size);
    total.rotation = pot.rotation;
    await this.tween.run(
      ms.land,
      (k) => dice.forEach((d) => d.s.scale.set(size * (1.12 - 0.12 * k), size * (0.88 + 0.12 * k))),
      ease.settle,
    );
    await this.tween.wait(carryDice ? ms.readTable : ms.read);
    const leave = async (): Promise<void> => {
      const carry = carryDice?.(
        dice.map((d) => ({
          x: turned ? w - d.s.x : d.s.x,
          y: turned ? h - d.s.y : d.s.y,
          size: DIE_SIZE * size,
        })),
      );
      // from here on they are drawn by the page, which lies over the board
      if (carry) for (const d of dice) d.s.visible = false;
      const home = carryDice
        ? this.tween.run(ms.home, carry ?? (() => undefined), ease.glide)
        : null;
      // the dice leave while the board already answers, so the reveal costs no extra time
      void this.tween
        .run(ms.fade, (k) => {
          for (const d of dice) {
            d.s.alpha = 1 - k;
            d.shadow.alpha = 1 - k;
          }
          total.alpha = 1 - k;
          total.y -= up * k * 1.5;
        })
        .then(() => {
          for (const d of dice) {
            d.s.destroy();
            d.shadow.destroy();
          }
          pot.destroy();
          total.destroy({ children: true });
        });
      await home;
    };
    if (carryDice) {
      this.lying = leave;
      this.moment({ kind: 'read' });
    } else await leave();
  }

  /** Dice as large as the screen allows. */
  private diceSize(): number {
    const { width, height } = this.app.screen;
    return Math.max(0.7, Math.min(1.2, Math.min(width, height) / 700));
  }

  /** What a throw takes on the canvas around its resting place, with the total above it. */
  diceRoom(): { readonly above: number; readonly below: number } {
    const size = this.diceSize();
    return { above: 112 * size, below: 40 * size };
  }

  /** Dice of a throw at a table still lie on the map. */
  get diceLie(): boolean {
    return this.lying !== null;
  }

  /** The dice leave the map for their place by the total. */
  async sendDiceHome(): Promise<void> {
    const leave = this.lying;
    this.lying = null;
    await leave?.();
  }

  /** The sum pops up on a paper disc: red for a seven, which wakes the robber. */
  private diceTotal(sum: number, at: Point, size: number): Container {
    const { theme, tex } = this;
    const hot = sum === 7;
    const { ms, ease } = theme.motion;
    const c = new Container({ position: at });
    const label = new Text({
      text: String(sum),
      style: {
        fontFamily: theme.type.display,
        fontSize: 42,
        fontWeight: 'bold',
        fill: hot ? theme.token.hot : theme.token.ink,
      },
    });
    label.anchor.set(0.5);
    c.addChild(sprite(tex.fx.badge), label);
    this.screenFx.addChild(c);
    void this.tween.run(ms.pop, (k) => c.scale.set(size * (0.2 + 0.8 * k)), ease.settle);
    const color = hot ? theme.token.hot : theme.highlight.color;
    this.juice.ring(this.screenFx, at, color, 105 * size, ms.pulse);
    this.juice.burst(this.screenFx, at, {
      shape: 'spark',
      n: 14,
      colors: [color, WHITE],
      speed: 330 * size,
      size: 10,
      life: ms.puff,
    });
    return c;
  }

  /** From the roll to the end of the turn the land that paid stays lit; a 7 leaves all as it is. */
  private lightRoll(sum: number, robber: number): void {
    if (sum === this.rolledSum) return;
    this.rolledSum = sum;
    const g = this.rolled.clear();
    if (sum === 0 || sum === 7) return;
    const { halo, fill, rim, dim } = this.theme.rolled;
    const lit: number[][] = [];
    this.board.hexes.forEach((hex, h) => {
      if (!this.isLand(h)) return;
      const { x, y } = this.L.hex(h);
      const at = (k: number) => this.L.hexCorners(k).map((v, i) => v + (i % 2 ? y : x));
      if (hex.token === sum && h !== robber) lit.push(at(0.93), at(0.95));
      else g.poly(at(1)).fill(dim);
    });
    for (const [width, color] of [
      [26, halo],
      [17, this.theme.token.ink],
      [11, rim],
    ] as const)
      for (const p of lit.filter((_, i) => i % 2 === (width === 26 ? 1 : 0))) {
        if (width === 26) g.poly(p).fill(fill);
        g.poly(p).stroke({ width, color, join: 'round' });
      }
  }

  /** Every hex with the rolled number answers; those that pay nobody only glimmer. */
  private glowProducers(next: RenderState, sum: number): void {
    if (this.juice.off || sum === 7) return;
    const token = this.tex.token[sum];
    // the numbers of a sea map are drawn a little larger than their art
    const grown = this.tokensLayer.children[0]?.scale.x;
    next.board.hexes.forEach((hex, h) => {
      if (hex.token !== sum || h === next.robber) return;
      const pays = (this.topo.hexVertices[h] as readonly number[]).some((v) => next.vertices[v]);
      this.juice.glowHex(
        this.glowLayer,
        this.L.hex(h),
        this.theme.highlight.color,
        token ? { baked: token, scale: this.sea && grown ? grown : token.scale } : null,
        this.theme.motion.ms.glow,
        pays ? 1 : 0.4,
      );
    });
  }

  /**
   * A piece falls, squashes and settles, with a puff in its owner's color. `at` is where it stands;
   * `rich` pieces (cities, capitals) land with sparks. `sfx` is what the board hears of it.
   */
  private dropIn(
    obj: Container,
    at: Point,
    seat: PlayerId,
    sfx: SoundId,
    rich = false,
  ): Promise<void> {
    const y = obj.y;
    const bx = obj.scale.x;
    const by = obj.scale.y;
    let hit = this.tween.reduced;
    if (hit) sound.play(sfx);
    return this.tween.run(
      this.theme.motion.ms.drop,
      (k) => {
        const pose = dropPose(k);
        obj.y = y - pose.lift * this.theme.motion.go.drop;
        obj.scale.set(bx * pose.sx, by * pose.sy);
        obj.alpha = Math.min(1, k * 5);
        if (hit || k < DROP_HIT) return;
        hit = true;
        sound.play(sfx);
        this.landing(at, seat, rich);
      },
      linear,
    );
  }

  private landing(at: Point, seat: PlayerId | null, rich: boolean): void {
    const { theme, juice, worldFx } = this;
    const { ms, go } = theme.motion;
    const color = seat === null ? theme.robber.light : (theme.players[seat]?.light ?? WHITE);
    juice.burst(worldFx, at, {
      shape: 'mote',
      n: 16,
      colors: [theme.sea.beach, WHITE, theme.sea.beach],
      speed: 260,
      size: 18,
      life: ms.puff,
      flat: 0.45,
      alpha: 0.6,
    });
    juice.ring(worldFx, at, color, rich ? 105 : 66, ms.pulse, 0.55);
    juice.thud(rich ? go.dipRich : go.dip);
    if (rich)
      juice.burst(
        worldFx,
        { x: at.x, y: at.y - 24 },
        {
          shape: 'spark',
          n: 26,
          colors: [theme.highlight.color, WHITE, color],
          speed: 420,
          size: 13,
          life: ms.firework,
          gravity: 420,
        },
      );
  }

  /** A quick burst on a board spot, for changes that move no piece. */
  private flash(at: Point, color: number): void {
    this.juice.ring(this.worldFx, at, color, 64);
    this.juice.burst(this.worldFx, at, {
      shape: 'spark',
      n: 9,
      colors: [color, WHITE],
      speed: 210,
      size: 11,
      life: this.theme.motion.ms.spark,
    });
  }

  /** Rings and spray where a hull stops. */
  private splash(at: Point): void {
    const { surf } = this.theme.sea;
    sound.play('splash');
    this.juice.ring(this.worldFx, at, WHITE, 58, this.theme.motion.ms.pulse, 0.5);
    this.juice.burst(this.worldFx, at, {
      shape: 'mote',
      n: 10,
      colors: [WHITE, surf],
      speed: 170,
      size: 9,
      life: this.theme.motion.ms.spark,
      gravity: 260,
      flat: 0.6,
      alpha: 0.85,
    });
  }

  private async moveRobber(to: number): Promise<void> {
    sound.play('robber');
    const from = this.robberSpot(this.shownRobber < 0 ? to : this.shownRobber);
    const dest = this.robberSpot(to);
    this.shownRobber = to;
    const base = this.tex.robber.scale;
    const { ms, ease, go } = this.theme.motion;
    /** Share of the time spent in the air; the rest is the heavy landing. */
    const AIR = 0.74;
    let hit = this.tween.reduced;
    await this.tween.run(
      ms.robber,
      (t) => {
        const f = Math.min(1, t / AIR);
        const k = ease.glide(f);
        const lift = Math.sin(f * Math.PI) * go.jump;
        const u = Math.max(0, (t - AIR) / (1 - AIR));
        const squash = u > 0 ? Math.cos(u * Math.PI * 2.5) * (1 - u) ** 2 * 0.24 : 0;
        const x = from.x + (dest.x - from.x) * k;
        const y = from.y + (dest.y - from.y) * k;
        const grow = base * (1 + lift / 300);
        this.robberSprite.position.set(x, y - lift);
        this.robberSprite.scale.set(grow * (1 + squash), grow * (1 - squash));
        this.robberShadow.position.set(x + 6 + lift * 0.35, y + 2 + lift * 0.15);
        this.robberShadow.scale.set(1.4 + lift / 80);
        this.robberShadow.alpha = 1 - lift / 120;
        if (hit || t < AIR) return;
        hit = true;
        sound.play('thump');
        this.landing(dest, null, false);
        this.juice.thud(go.dipRobber);
        // the land he takes goes dark for a moment
        const dark = this.theme.token.hot;
        this.juice.glowHex(this.glowLayer, this.L.hex(to), dark, null, ms.robber);
      },
      linear,
    );
  }

  /** Light runs along the network that just became the longest. */
  private sweepRoute(player: PlayerId, next: RenderState): void {
    const mine = next.edges.flatMap((o, e) =>
      o === player || next.sea?.ships[e] === player ? [this.L.edge(e)] : [],
    );
    mine.sort((a, b) => a.x - b.x || a.y - b.y);
    this.juice.sweep(
      this.worldFx,
      mine,
      this.theme.hexRadius,
      this.theme.highlight.color,
      this.theme.motion.ms.sweep,
    );
  }

  /** The winner's buildings hop one after another under fireworks. The dialog waits for this. */
  private async salute(player: PlayerId): Promise<void> {
    if (this.tween.reduced) return;
    const seat = this.theme.players[player] as Theme['players'][number];
    const mine = [...this.pieceSprites]
      .filter(([v]) => this.shownVertices[v]?.owner === player)
      .map(([, s]) => ({ s, x: s.x, y: s.y }))
      .sort((a, b) => a.x - b.x);
    let fired = 0;
    const { ms, go } = this.theme.motion;
    await this.tween.run(
      ms.win,
      (k) => {
        mine.forEach((p, i) => {
          const t = (k - (0.5 * i) / mine.length) / 0.5;
          p.s.y =
            p.y - (t > 0 && t < 1 ? Math.abs(Math.sin(t * Math.PI * 2)) * go.hop * (1 - t) : 0);
        });
        const due = Math.min(6, Math.floor(k * 7));
        for (; fired < due; fired++) {
          const p = mine[fired % mine.length];
          if (!p) break;
          // the same house never fires twice from the same height
          const up = { x: p.x + (fired % 3) * 40 - 40, y: p.y - 90 - (fired % 2) * 70 };
          this.juice.ring(this.worldFx, up, seat.light, 120, ms.puff);
          this.juice.burst(this.worldFx, up, {
            shape: 'spark',
            n: 26,
            colors: [this.theme.highlight.color, seat.light, WHITE],
            speed: 520,
            size: 15,
            life: ms.firework,
            gravity: 380,
          });
        }
      },
      linear,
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
      (this.topo.hexVertices[h] as readonly number[]).some(
        (v) => next.vertices[v]?.owner === player,
      )
        ? [h]
        : [],
    );
  }

  /** The mist over a hex lifts and shows what is there. */
  private async reveal(
    h: number,
    terrain: Board['hexes'][number]['terrain'],
    token: number | null,
  ) {
    sound.play('reveal');
    this.syncTokens({
      ...this.board,
      hexes: this.board.hexes.map((t, i) => (i === h ? { ...t, terrain, token } : t)),
    });
    const fog = this.tex.terrain.unknown[0];
    if (!fog || this.tween.reduced) return;
    const { x, y } = this.L.hex(h);
    const s = sprite(fog);
    s.position.set(x, y);
    this.worldFx.addChild(s);
    await this.tween.run(this.theme.motion.ms.mist, (k) => {
      s.alpha = 1 - k;
      s.scale.set(fog.scale * (1 + 0.3 * k));
      s.position.set(x + 14 * k, y - 26 * k);
    });
    s.destroy();
  }

  /**
   * The island is laid on the sea. The first frame is drawn at once, so whoever shows the board now
   * never sees it finished for a moment. `finish` ends it early.
   */
  async open(): Promise<void> {
    if (this.tween.reduced) return;
    const cached = this.sea ? [] : [this.tilesLayer, this.tokensLayer, this.harborLayer];
    // cached layers are one picture each: their pieces cannot move until they are taken apart
    for (const c of cached) c.cacheAsTexture(false);
    this.scaleLabels();
    const tiles = this.tilesLayer.children;
    const rim = tiles.at(-1);
    const land = tiles.filter((c) => c instanceof Sprite);
    const pose = layIsland(
      {
        land,
        numbers: this.tokensLayer.children,
        shore: [...tiles.filter((c) => c !== rim && !(c instanceof Sprite)), this.zone],
        late: [
          ...(rim ? [rim] : []),
          this.harborLayer,
          this.roads,
          this.buildings,
          this.robberLayer,
          ...(this.sea ? [this.sea.markers, this.sea.lanes, this.sea.pirateLayer] : []),
        ],
      },
      this.theme.motion,
    );
    const { ms } = this.theme.motion;
    const done = this.tween.run(ms.open, (k) => pose(k * ms.open), linear);
    this.app.render();
    await done;
    for (const c of cached) c.cacheAsTexture({ resolution: 2, antialias: true });
    this.labelZoom = 0;
  }

  /** Ends the opening where it would have ended. */
  finish(): void {
    this.tween.finish();
  }

  /**
   * Animates `events` (in order) and leaves the scene showing `next`. A tap on the board meanwhile
   * plays the rest of them four times as fast.
   */
  async play(next: RenderState, events: readonly GameEvent[]): Promise<void> {
    this.playing += 1;
    try {
      await this.playEvents(next, events);
    } finally {
      this.playing -= 1;
      if (this.playing === 0) {
        this.tween.rush = 1;
        sound.quiet = false;
      }
      this.hurrySounds();
    }
  }

  private async playEvents(next: RenderState, events: readonly GameEvent[]): Promise<void> {
    const flights: Promise<void>[] = [];
    const m = this.theme.motion;
    const step = dealStep(events, m.ms.step);
    // the light of the last roll goes out with the turn
    if (next.lastRoll === null) this.lightRoll(0, next.robber);
    let sum = 0;
    let lastVertex = -1;
    let stagger = 0;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i] as GameEvent;
      if ('player' in ev) sound.quiet = this.opts.quiet?.(ev.player) ?? false;
      const beat = momentOf(ev);
      if (beat) this.moment(beat);
      switch (ev.type) {
        case 'dice_rolled': {
          sum = ev.dice[0] + ev.dice[1];
          const o = events[i + 1];
          await this.rollDice(ev.dice[0], ev.dice[1], o?.type === 'omen_rolled' ? o.face : null);
          this.lightRoll(sum, next.robber);
          this.glowProducers(next, sum);
          break;
        }
        case 'raiders_advanced':
          // the HUD raider panel moves the ship; this keeps the roll's rhythm
          this.shownRaiders = ev.position;
          sound.play(marchOf(ev.position));
          await this.tween.wait(m.ms.advance);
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
          this.shownRaiders = 0;
          break;
        }
        case 'boon_due':
        case 'boon_drawn':
          if (ev.track === null) break;
          sound.play('card');
          flights.push(
            this.flyCard(
              this.tex.x.boonCard[ev.track],
              this.anchor('bank'),
              this.anchor(ev.player),
              stagger++ * step,
              ev.player,
            ),
          );
          break;
        case 'commodities_produced':
          sound.play('deal');
          for (let k = 0; k < Math.min(ev.amount, 4); k++)
            flights.push(
              this.flyCard(
                this.tex.x.commodityCard[ev.commodity],
                this.anchor('bank'),
                this.anchor(ev.player),
                stagger++ * step,
                ev.player,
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
          if (s)
            await this.dropIn(
              s,
              { x: s.x, y: s.y },
              ev.player,
              PIECE_SOUNDS[ev.type],
              ev.type === 'capital_claimed',
            );
          break;
        }
        case 'improved':
          // the capital that comes with it has a sound of its own
          if (!events.some((e) => e.type === 'capital_claimed')) sound.play(growOf(ev.level));
          break;
        case 'knight_activated':
        case 'knight_promoted':
          sound.play('knight');
          this.syncExp(next.exp);
          this.flash(this.L.vertex(ev.vertex), this.theme.highlight.color);
          break;
        case 'knight_moved':
        case 'knight_relocated':
          sound.play('knight');
          this.syncExp(next.exp);
          break;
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
              this.flyCard(ev.resource, from, this.anchor(ev.player), stagger++ * step, ev.player),
            );
          }
          sound.play('deal');
          break;
        }
        case 'payment_due':
          sound.play('deal');
          break;
        case 'setup_settlement_placed': {
          lastVertex = ev.vertex;
          const b = next.vertices[ev.vertex];
          if (b) {
            this.shownVertices[ev.vertex] = b;
            await this.dropIn(
              this.placeBuilding(ev.vertex, b),
              this.L.vertex(ev.vertex),
              b.owner,
              b.kind,
            );
          }
          break;
        }
        case 'setup_resources_granted': {
          const hexes = (this.topo.vertexHexes[lastVertex] as readonly number[] | undefined) ?? [];
          sound.play('deal');
          for (const h of hexes) {
            const t = next.board.hexes[h];
            const r = t ? TERRAIN_RESOURCE[t.terrain] : null;
            if (r === null) continue;
            flights.push(
              this.flyCard(
                r,
                this.screenOf(this.L.hex(h).x, this.L.hex(h).y),
                this.anchor(ev.player),
                stagger++ * step,
                ev.player,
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
            // drawn in board coordinates: turn and squash it around its own middle
            const mid = this.L.edge(edge);
            g.pivot.set(mid.x, mid.y);
            g.position.set(mid.x, mid.y);
            this.worldFx.addChild(g);
            await this.dropIn(g, mid, ev.player, 'road');
            g.destroy();
            this.shownEdges[edge] = ev.player;
            this.redrawRoads();
          } else if (ev.type === 'built') {
            const b = next.vertices[ev.at];
            lastVertex = ev.at;
            if (b) {
              this.shownVertices[ev.at] = b;
              const s = this.placeBuilding(ev.at, b);
              await this.dropIn(s, this.L.vertex(ev.at), b.owner, b.kind, b.kind === 'city');
            }
          }
          break;
        }
        case 'setup_ship_placed':
        case 'ship_built':
          sound.play('ship');
          await this.sea?.shipBuilt(ev.player, ev.edge);
          this.splash(this.L.edge(ev.edge));
          break;
        case 'ship_moved':
          sound.play('ship');
          await this.sea?.shipMoved(ev.player, ev.from, ev.to);
          this.splash(this.L.edge(ev.to));
          break;
        case 'pirate_moved':
          sound.play('pirate');
          await this.sea?.pirateMoved(ev.hex);
          this.splash(this.L.hex(ev.hex));
          this.juice.thud(this.theme.motion.go.dipDice);
          break;
        case 'hex_revealed':
          await this.reveal(ev.hex, ev.terrain, ev.token);
          this.flash(this.L.hex(ev.hex), this.theme.highlight.color);
          break;
        case 'island_bonus':
          sound.play('bonus');
          if (next.sea)
            await this.sea?.bonus(next.sea, ev.island, ev.points, this.L.vertex(lastVertex));
          break;
        case 'gold_picked':
          sound.play('card');
          flights.push(
            this.flyCard(
              ev.resource,
              this.anchor('bank'),
              this.anchor(ev.player),
              stagger++ * 90,
              ev.player,
            ),
          );
          break;
        case 'robber_moved':
          await this.moveRobber(ev.hex);
          break;
        case 'card_stolen':
          sound.play('card');
          flights.push(
            this.flyCard(
              ev.resource ?? 'dev',
              this.anchor(ev.victim),
              this.anchor(ev.thief),
              0,
              ev.thief,
            ),
          );
          break;
        case 'player_discarded':
          sound.play('card');
          for (let i = 0; i < Math.min(ev.count, 6); i++)
            flights.push(
              this.flyCard('dev', this.anchor(ev.player), this.anchor('bank'), i * step),
            );
          break;
        case 'dev_card_played':
        case 'boon_played':
        case 'card_by_hand':
          sound.play('card');
          break;
        case 'dev_card_bought':
          sound.play('card');
          flights.push(
            this.flyCard('dev', this.anchor('bank'), this.anchor(ev.player), 0, ev.player),
          );
          break;
        case 'bank_traded':
          sound.play('trade');
          flights.push(this.flyCard(ev.give, this.anchor(ev.player), this.anchor('bank'), 0));
          flights.push(
            this.flyCard(ev.receive, this.anchor('bank'), this.anchor(ev.player), step, ev.player),
          );
          break;
        case 'trade_completed':
          sound.play('trade');
          flights.push(
            this.flyCard('dev', this.anchor(ev.player), this.anchor(ev.partner), 0, ev.partner),
          );
          flights.push(
            this.flyCard('dev', this.anchor(ev.partner), this.anchor(ev.player), step, ev.player),
          );
          break;
        case 'monopoly_taken':
        case 'resources_gained':
          sound.play('card');
          flights.push(
            this.flyCard(
              ev.type === 'monopoly_taken' ? ev.resource : 'dev',
              this.anchor('bank'),
              this.anchor(ev.player),
              0,
              ev.player,
            ),
          );
          break;
        case 'longest_road_changed':
          if (ev.holder === null) break;
          sound.play('route');
          this.sweepRoute(ev.holder, next);
          break;
        case 'largest_army_changed':
          if (ev.holder !== null) sound.play('army');
          break;
        case 'turn_started':
          sound.play('turn');
          break;
        case 'game_won':
          sound.play('win');
          // the last piece stands before the board celebrates
          await this.salute(ev.player);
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
    for (const layer of [this.highlights, this.lands])
      layer.removeChildren().forEach((c) => c.destroy());
    this.highlighted.clear();
    this.onPick = onPick;
    this.order = [];
    this.setArmed(null);
    const { theme, L } = this;
    const gold = theme.highlight.color;
    // dark edges keep the marks off the pale beach
    const ink = theme.token.ink;
    // on a small map view marks and mouse areas grow in world units, so they keep a usable size
    const zoom = this.world.scale.x;
    const k = Math.min(2.1, Math.max(1, 0.42 / zoom));
    const reach = (units: number) => Math.min(theme.hexRadius * 0.3, Math.max(units, 10 / zoom));
    const add = (g: Graphics, kind: Pick['kind'], id: number) => {
      g.eventMode = 'static';
      g.cursor = 'pointer';
      g.on('pointerover', () => g.scale.set(1.22));
      g.on('pointerout', () => g.scale.set(1));
      // fingers are handled for the whole board at once (see tapNearest)
      g.on('pointertap', (e: FederatedPointerEvent) => {
        if (!this.dragged && e.pointerType !== 'touch') this.onPick?.({ kind, id });
      });
      (kind === 'hex' ? this.lands : this.highlights).addChild(g);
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
      // a row of lamps, so an empty place never looks like a road of the yellow player
      for (const [width, color] of [
        [21, gold],
        [16, ink],
      ] as const)
        g.moveTo(-half, 0)
          .lineTo(half, 0)
          .stroke({ width: width * k, color, cap: 'round' });
      const lamp = Math.min(6 * k, half * 0.36);
      for (const at of [-0.92, 0, 0.92]) g.circle(at * half, 0, lamp).fill(theme.highlight.hover);
      const w = reach(12);
      g.hitArea = new Polygon([-half - 6, -w, half + 6, -w, half + 6, w, -half - 6, w]);
      g.position.set(x, y);
      g.rotation = angle;
      add(g, 'edge', e);
    }
    for (const v of targets.vertices) {
      const g = new Graphics();
      g.circle(0, 0, 19 * k).fill({ color: gold, alpha: 0.3 });
      g.circle(0, 0, 14 * k).stroke({ width: 11 * k, color: ink });
      g.circle(0, 0, 14 * k).stroke({ width: 5 * k, color: gold });
      g.circle(0, 0, 4.5 * k).fill(theme.highlight.hover);
      g.hitArea = new Circle(0, 0, reach(24));
      g.position.set(L.vertex(v).x, L.vertex(v).y);
      add(g, 'vertex', v);
    }
    this.lands.alpha = this.highlights.alpha = 1;
    // reading order for keyboard users: top to bottom, then along the row
    this.order.sort((a, b) => this.at(a).y - this.at(b).y || this.at(a).x - this.at(b).x);
    this.focusRing = new Graphics();
    this.focusRing.eventMode = 'none';
    this.armRing = new Graphics();
    this.armRing.eventMode = 'none';
    this.highlights.addChild(this.focusRing, this.armRing);
    this.focusIdx = this.order.length > 0 && this.canvasFocused ? 0 : -1;
    this.drawFocus();
  }

  private at(p: Pick): { x: number; y: number } {
    return p.kind === 'vertex'
      ? this.L.vertex(p.id)
      : p.kind === 'edge'
        ? this.L.edge(p.id)
        : this.L.hex(p.id);
  }

  private setArmed(p: Pick | null): void {
    if (p === null && this.armed === null) return;
    this.armed = p;
    this.armRing.clear();
    if (p) {
      const { x, y } = this.at(p);
      const r = Math.max(p.kind === 'hex' ? 70 : 34, 15 / this.world.scale.x);
      const w = Math.max(6, 3 / this.world.scale.x);
      this.armRing.circle(x, y, r).stroke({ width: w * 1.9, color: this.theme.token.ink });
      this.armRing.circle(x, y, r).stroke({ width: w, color: WHITE });
    }
    this.opts.onArm?.(p);
  }

  /** Acts on the armed spot (the confirm button), or drops it. */
  resolveArmed(go: boolean): void {
    const p = this.armed;
    this.setArmed(null);
    if (p && go) this.onPick?.(p);
  }

  /**
   * A finger tap picks the nearest legal spot. Spots under 44 px are only armed by the first tap,
   * because a finger covers several of them at once.
   */
  private tapNearest(x: number, y: number): void {
    const zoom = this.world.scale.x;
    const w = this.world.toLocal({ x, y });
    let best: Pick | null = null;
    let dist = Infinity;
    for (const p of this.order) {
      const q = this.at(p);
      const d = Math.hypot(q.x - w.x, q.y - w.y);
      if (d < dist) [best, dist] = [p, d];
    }
    if (!best) return;
    const R = this.theme.hexRadius;
    const size = zoom * (best.kind === 'hex' ? R * 1.5 : best.kind === 'edge' ? 36 : 48);
    if (dist * zoom > Math.max(34, best.kind === 'hex' ? R * 0.9 * zoom : 0)) {
      this.setArmed(null);
      return;
    }
    const again = this.armed?.kind === best.kind && this.armed.id === best.id;
    if (again || size >= 44) {
      this.setArmed(null);
      this.onPick?.(best);
    } else this.setArmed(best);
  }

  private get canvasFocused(): boolean {
    return document.activeElement === this.app.canvas;
  }

  private drawFocus(): void {
    const g = this.focusRing;
    g.clear();
    const p = this.order[this.focusIdx];
    // a click or tap also focuses the canvas; the ring is for keyboard users only
    if (!p || !this.app.canvas.matches(':focus-visible')) return;
    const w = this.at(p);
    const k = Math.min(1.7, Math.max(1, 0.42 / this.world.scale.x));
    const r = (p.kind === 'hex' ? 46 : 30) * k;
    g.circle(w.x, w.y, r).stroke({ width: 7 * k, color: this.theme.token.ink });
    g.circle(w.x, w.y, r).stroke({ width: 3.5 * k, color: WHITE });
  }

  private emitFocus(): void {
    const p = this.order[this.focusIdx];
    if (p) this.reveals(p);
    this.opts.onFocus?.(p ? { ...p, index: this.focusIdx + 1, total: this.order.length } : null);
  }

  /** Brings a spot chosen by keyboard back on screen when the board is zoomed in. */
  private reveals(p: Pick): void {
    if (!this.userView) return;
    const s = this.spotOnScreen(p);
    const v = this.viewport();
    if (s.x > v.x && s.x < v.x + v.w && s.y > v.y && s.y < v.y + v.h) return;
    this.world.x += v.x + v.w / 2 - s.x;
    this.world.y += v.y + v.h / 2 - s.y;
    this.keepInView();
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
      } else if (e.key === '+' || e.key === '=' || e.key === '-') {
        const v = this.viewport();
        this.zoomAt(v.x + v.w / 2, v.y + v.h / 2, e.key === '-' ? 0.8 : 1.25);
      } else if (e.key === '0') this.resetView();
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
    g.stroke({ width: 2.5, color: this.theme.token.hot });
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
          this.moved(true);
          this.keepInView();
        }
      } else if (pointers.size === 2) {
        pointers.set(e.pointerId, cur);
        const [p, q] = [...pointers.values()] as [
          { x: number; y: number },
          { x: number; y: number },
        ];
        const d = Math.hypot(p.x - q.x, p.y - q.y);
        if (pinch > 0) {
          // the fingers' midpoint drags the board while their distance zooms it
          world.x += (cur.x - prev.x) / 2;
          world.y += (cur.y - prev.y) / 2;
          this.zoomAt((p.x + q.x) / 2, (p.y + q.y) / 2, d / pinch);
        }
        pinch = d;
        this.dragged = true;
      }
      pointers.set(e.pointerId, cur);
    });
    const up = (e: FederatedPointerEvent) => {
      pointers.delete(e.pointerId);
      pinch = 0;
    };
    app.stage.on('pointertap', (e: FederatedPointerEvent) => {
      if (this.playing > 0 && !this.dragged) {
        this.tween.rush = this.theme.motion.rush;
        this.hurrySounds();
      }
      if (e.pointerType === 'touch' && !this.dragged) this.tapNearest(e.global.x, e.global.y);
    });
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
    // a quick second tap confirms a spot, so only a mouse double-click resets the view
    let touch = false;
    app.canvas.addEventListener('pointerdown', (e) => (touch = e.pointerType === 'touch'));
    app.canvas.addEventListener('dblclick', () => {
      if (!touch) this.resetView();
    });
  }

  private moved(on: boolean): void {
    if (this.userView === on) return;
    this.userView = on;
    this.opts.onView?.(on);
  }

  /** Back to the whole board. */
  resetView(): void {
    this.moved(false);
    this.fit();
  }

  /** The part of the canvas the HUD leaves free. */
  private viewport(): { x: number; y: number; w: number; h: number } {
    const { width, height } = this.app.screen;
    const ins = this.opts.insets?.() ?? { top: 0, right: 0, bottom: 0, left: 0 };
    return {
      x: ins.left,
      y: ins.top,
      w: Math.max(100, width - ins.left - ins.right),
      h: Math.max(100, height - ins.top - ins.bottom),
    };
  }

  /** The middle of the free area always shows some of the board, so it cannot be lost. */
  private keepInView(): void {
    const v = this.viewport();
    const b = this.L.bounds;
    const w = this.world;
    const s = w.scale.x;
    const clamp = (at: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, at));
    w.x = clamp(w.x, v.x + v.w / 2 - (b.x + b.width) * s, v.x + v.w / 2 - b.x * s);
    w.y = clamp(w.y, v.y + v.h / 2 - (b.y + b.height) * s, v.y + v.h / 2 - b.y * s);
  }

  /** Screen box of the board with its harbor signs (for layout tests). */
  boardOnScreen(): { x: number; y: number; width: number; height: number } {
    const { x, y, width, height } = this.reach();
    const a = this.screenOf(x, y);
    const s = this.world.scale.x;
    return { x: a.x, y: a.y, width: width * s, height: height * s };
  }

  private zoomAt(sx: number, sy: number, factor: number): void {
    const w = this.world;
    const base = this.fitScale();
    // a fitted sea map is small: let it grow to the size a 44 px spot needs
    const next = Math.min(Math.max(base * 3, 1.2), Math.max(base * 0.8, w.scale.x * factor));
    const k = next / w.scale.x;
    w.x = sx - (sx - w.x) * k;
    w.y = sy - (sy - w.y) * k;
    w.scale.set(next);
    this.moved(true);
    this.keepInView();
  }

  private fitScale(): number {
    const { w, h } = this.viewport();
    const b = this.reach();
    const air = this.theme.hexRadius * (this.sea ? 0.3 : 0.2);
    return Math.min(w / (b.width + air), h / (b.height + air));
  }

  /** What has to be seen: the land and its harbor signs, or a whole sea map. */
  private reach(): { x: number; y: number; width: number; height: number } {
    const b = this.L.bounds;
    if (this.sea) return b;
    const spots = this.board.harbors.map((hb) => this.signSpot(hb.edge));
    const r = SIGN * (this.app.screen.width <= 700 ? 1.28 : 1) + 3;
    const beach = this.theme.hexRadius * 0.16;
    const x = Math.min(b.x - beach, ...spots.map((p) => p.x - r));
    const y = Math.min(b.y - beach, ...spots.map((p) => p.y - r));
    return {
      x,
      y,
      width: Math.max(b.x + b.width + beach, ...spots.map((p) => p.x + r)) - x,
      height: Math.max(b.y + b.height + beach, ...spots.map((p) => p.y + r)) - y,
    };
  }

  /** Fits the board to the viewport (unless the user has panned or zoomed). */
  fit(): void {
    // Pixi's own resizeTo handler is deferred a frame; resize now so we measure the new size
    this.app.resize();
    const { width, height } = this.app.screen;
    this.waterSprite.width = width;
    this.waterSprite.height = height;
    const vg = new FillGradient({
      type: 'radial',
      center: { x: 0.5, y: 0.5 },
      innerRadius: 0,
      outerCenter: { x: 0.5, y: 0.5 },
      outerRadius: 0.75,
      colorStops: [
        { offset: 0, color: this.theme.sea.vignette[0] },
        { offset: 0.6, color: this.theme.sea.vignette[0] },
        { offset: 1, color: this.theme.sea.vignette[1] },
      ],
      textureSpace: 'local',
    });
    this.vignette.clear().rect(0, 0, width, height).fill(vg);
    if (this.userView) return;
    const v = this.viewport();
    const b = this.reach();
    const s = this.fitScale();
    this.world.scale.set(s);
    this.world.position.set(
      v.x + v.w / 2 - (b.x + b.width / 2) * s,
      v.y + v.h / 2 - (b.y + b.height / 2) * s,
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
}
