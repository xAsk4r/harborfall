import {
  Container,
  FillGradient,
  Graphics,
  Rectangle,
  RenderTexture,
  Text,
  Texture,
  type Renderer,
} from 'pixi.js';
import { RESOURCES, type Resource, type Terrain } from '../engine';
import { artRng, createLayout } from './layout';
import { GAME_SEATS, type Theme } from './theme';
import { loadAtlas, loadIcon } from './art';
import { buildExpansionTextures, type ExpansionTextures } from './expansionArt';
import { buildSeaTextures, type SeaTextures } from './seaArt';

/** A baked texture plus the anchor that puts its logical origin where it belongs. */
export interface Baked {
  /** Filled in by `Packer.flush`: a sub-rectangle of a shared atlas. */
  texture: Texture;
  readonly anchor: { x: number; y: number };
  /** World units per texture unit when drawn on the board. */
  scale: number;
}

export interface TextureSet {
  terrain: Record<Terrain, Baked[]>;
  token: Record<number, Baked>;
  settlement: Baked[];
  city: Baked[];
  robber: Baked;
  shadow: Baked;
  card: Record<Resource | 'dev', Baked>;
  dieFace: Baked[];
  /** The die that opens the city gates. */
  dieRed: Baked[];
  /** Harbor sign icons; a type is missing when its file did not load. */
  harborIcon: Partial<Record<Resource, Texture>>;
  water: Texture;
  /** Expansion pieces, dice faces and cards. */
  x: ExpansionTextures;
  /** Ships, pirate, decorations and island marker; null outside seafaring games. */
  sea: SeaTextures | null;
  /** White effect shapes, tinted when used. */
  fx: FxTextures;
  /** The shared atlas textures every other entry is a frame of. */
  atlases?: Texture[];
}

export interface FxTextures {
  /** Soft round puff: dust, spray, glow. */
  readonly mote: Baked;
  /** Four-pointed glint. */
  readonly spark: Baked;
  readonly ring: Baked;
  /** Hex that is brightest at its rim and clear in the middle, so the number stays readable. */
  readonly hex: Baked;
  readonly gull: Baked;
  /** Paper disc behind the dice total. */
  readonly badge: Baked;
}

const TERRAINS: readonly Terrain[] = [
  'forest',
  'pasture',
  'fields',
  'hills',
  'mountains',
  'desert',
];
/** Terrain that exists only on sea maps. */
const SEA_TERRAINS: readonly Terrain[] = ['sea', 'gold', 'unknown'];
export const pipsFor = (n: number): number => 6 - Math.abs(7 - n);

/**
 * Collects display objects, then renders them once per resolution into a shared
 * atlas texture. Each `Baked` ends up pointing at its own frame of that atlas, so
 * every sprite of one kind shares a GPU texture (fewer binds, one batch).
 */
export class Packer {
  private readonly items: { obj: Container; res: number; baked: Baked }[] = [];

  add(obj: Container, res = 2, scale = 1): Baked {
    const b = obj.getLocalBounds();
    const baked: Baked = {
      texture: Texture.EMPTY,
      anchor: { x: -b.minX / b.width, y: -b.minY / b.height },
      scale,
    };
    this.items.push({ obj, res, baked });
    return baked;
  }

  /**
   * Returns the atlas textures it created (for tests and teardown). `mipmaps` keep the art smooth
   * on maps drawn far below its size. Renders a few pieces per
   * task and yields in between, so start-up has no long main-thread task.
   */
  async flush(renderer: Renderer, { perTask = 3, mipmaps = false } = {}): Promise<Texture[]> {
    const PAD = 4;
    const atlases: Texture[] = [];
    for (const res of [...new Set(this.items.map((i) => i.res))]) {
      const group = this.items.filter((i) => i.res === res);
      const maxW = Math.floor(4096 / res); // logical units that fit a 4096px texture
      const root = new Container();
      const spots: { px: number; py: number; w: number; h: number }[] = [];
      let x = 0;
      let y = 0;
      let rowH = 0;
      for (const { obj } of group) {
        const b = obj.getLocalBounds();
        const w = Math.ceil(b.width) + PAD * 2;
        const h = Math.ceil(b.height) + PAD * 2;
        if (x + w > maxW) {
          x = 0;
          y += rowH;
          rowH = 0;
        }
        obj.position.set(x + PAD - b.minX, y + PAD - b.minY);
        root.addChild(obj);
        spots.push({ px: x + PAD, py: y + PAD, w: b.width, h: b.height });
        x += w;
        rowH = Math.max(rowH, h);
      }
      const W = Math.ceil(maxW > x && y === 0 ? x : maxW);
      const H = Math.ceil(y + rowH);
      const atlas = RenderTexture.create({
        width: W,
        height: H,
        resolution: res,
        antialias: true,
        autoGenerateMipmaps: mipmaps,
      });
      const objs = [...root.children];
      for (let i = 0; i < objs.length; i += perTask) {
        const part = new Container();
        for (const o of objs.slice(i, i + perTask)) part.addChild(o);
        renderer.render({ container: part, target: atlas, clear: false });
        part.destroy({ children: true });
        await new Promise<void>((r) => setTimeout(r, 0));
      }
      atlas.source.updateMipmaps();
      group.forEach((it, i) => {
        const s = spots[i] as { px: number; py: number; w: number; h: number };
        it.baked.texture = new Texture({
          source: atlas.source,
          frame: new Rectangle(s.px, s.py, s.w, s.h),
        });
      });
      root.destroy({ children: true });
      atlases.push(atlas);
    }
    this.items.length = 0;
    return atlases;
  }
}

/** Clips the infinite line through (px,py) with direction (dx,dy) to an axis-aligned rect. */
function clipLine(
  px: number,
  py: number,
  dx: number,
  dy: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
) {
  let t0 = -Infinity;
  let t1 = Infinity;
  const axes: [number, number, number, number][] = [
    [px, dx, x0, x1],
    [py, dy, y0, y1],
  ];
  for (const [p, d, lo, hi] of axes) {
    if (d === 0) {
      if (p < lo || p > hi) return null;
      continue;
    }
    let a = (lo - p) / d;
    let b = (hi - p) / d;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
  }
  const seg: [number, number, number, number] = [
    px + dx * t0,
    py + dy * t0,
    px + dx * t1,
    py + dy * t1,
  ];
  return t0 < t1 ? seg : null;
}

/** Draws the seat's identifying pattern inside a rectangle. */
export function patternRect(
  g: Graphics,
  pattern: Theme['players'][number]['pattern'],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: number,
): void {
  const step = 5;
  if (pattern === 'stripes' || pattern === 'hatch') {
    const dirs = pattern === 'hatch' ? [1, -1] : [1];
    for (const dir of dirs) {
      for (let c = -40; c <= 40; c += step) {
        const seg = clipLine(x0 + (x1 - x0) / 2 + c, y0 + (y1 - y0) / 2, 1, dir, x0, y0, x1, y1);
        if (seg) g.moveTo(seg[0], seg[1]).lineTo(seg[2], seg[3]);
      }
    }
    g.stroke({ width: 1.3, color, alpha: 0.6 });
  } else if (pattern === 'dots') {
    for (let y = y0 + 3; y < y1 - 1; y += step) {
      for (let x = x0 + 3 + ((y - y0) % (2 * step) ? step / 2 : 0); x < x1 - 1; x += step)
        g.circle(x, y, 1.1);
    }
    g.fill({ color, alpha: 0.65 });
  } else if (pattern === 'waves' || pattern === 'bands') {
    for (let y = y0 + 3; y < y1; y += step) {
      g.moveTo(x0, y);
      if (pattern === 'bands') g.lineTo(x1, y);
      else for (let x = x0; x < x1; x += 2) g.lineTo(x, y + Math.sin(x * 1.3));
    }
    g.stroke({ width: 1.3, color, alpha: 0.6 });
  }
}

function terrainTexture(pk: Packer, theme: Theme, terrain: Terrain, variant: number): Baked {
  const R = theme.hexRadius;
  const L = createLayout(R);
  const c = theme.terrain[terrain];
  const rnd = artRng([...TERRAINS, ...SEA_TERRAINS].indexOf(terrain) * 977 + variant * 131 + 7);
  const g = new Graphics();
  const pts = L.hexCorners(1);
  g.poly(pts).fill(c.base);

  const inside = (x: number, y: number, k = 0.92) => {
    const ax = Math.abs(x);
    const ay = Math.abs(y);
    return ay <= (Math.sqrt(3) / 2) * R * k && ax <= R * k - ay / Math.sqrt(3);
  };
  // hand-painted dabs
  for (let i = 0; i < 260; i++) {
    const x = (rnd() * 2 - 1) * R;
    const y = (rnd() * 2 - 1) * R;
    if (!inside(x, y, 0.95)) continue;
    const light = rnd() < 0.5;
    g.ellipse(x, y, 3 + rnd() * 7, 2 + rnd() * 3).fill({
      color: light ? c.light : c.dark,
      alpha: 0.1 + rnd() * 0.18,
    });
  }
  drawMotif(g, terrain, theme, R, rnd);

  // soft inner bevel: lit edges face the light (top-left)
  const lx = theme.light.x / Math.hypot(theme.light.x, theme.light.y);
  const ly = theme.light.y / Math.hypot(theme.light.x, theme.light.y);
  const inset = L.hexCorners(0.9);
  for (let i = 0; i < 6; i++) {
    const ax = inset[i * 2] as number;
    const ay = inset[i * 2 + 1] as number;
    const bx = inset[((i + 1) % 6) * 2] as number;
    const by = inset[((i + 1) % 6) * 2 + 1] as number;
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    const d = (mx * lx + my * ly) / Math.hypot(mx, my);
    const color = d > 0 ? 0xffffff : 0x000000;
    const strength = Math.abs(d);
    if (strength < 0.15) continue;
    g.moveTo(ax, ay)
      .lineTo(bx, by)
      .stroke({ width: 12, color, alpha: 0.08 * strength, cap: 'round' });
    g.moveTo(ax, ay)
      .lineTo(bx, by)
      .stroke({ width: 4, color, alpha: 0.16 * strength, cap: 'round' });
  }
  g.poly(pts).stroke({ width: 3, color: c.dark, alpha: 0.75 });
  return pk.add(g, 2, 0.97);
}

function drawMotif(
  g: Graphics,
  terrain: Terrain,
  theme: Theme,
  R: number,
  rnd: () => number,
): void {
  const c = theme.terrain[terrain];
  const spots: [number, number][] = [
    [-0.47, -0.36],
    [0.47, -0.36],
    [-0.4, 0.5],
    [0.4, 0.5],
    [0, -0.68],
  ];
  const P = (u: number, v: number): [number, number] => [u * R, v * R];
  switch (terrain) {
    case 'forest':
      for (const [u, v] of spots) {
        const [x, y] = P(u, v);
        const s = 0.85 + rnd() * 0.3;
        g.ellipse(x + 6 * s, y + 13 * s, 10 * s, 3 * s).fill({ color: 0x000000, alpha: 0.18 });
        g.rect(x - 2 * s, y + 4 * s, 4 * s, 9 * s).fill(c.accent);
        for (let k = 0; k < 3; k++) {
          const w = (13 - k * 3) * s;
          const top = y - (6 + k * 7) * s;
          g.poly([x - w, top + 12 * s, x + w, top + 12 * s, x, top - 2 * s]).fill(
            k === 2 ? c.light : c.dark,
          );
          g.poly([x, top - 2 * s, x + w, top + 12 * s, x + w * 0.3, top + 12 * s]).fill({
            color: 0x000000,
            alpha: 0.15,
          });
        }
      }
      break;
    case 'pasture': {
      for (const [u, v] of [spots[0], spots[3]] as [number, number][]) {
        const [x, y] = P(u, v);
        g.ellipse(x + 4, y + 9, 13, 3.5).fill({ color: 0x000000, alpha: 0.18 });
        for (const [dx, dy] of [
          [-6, -2],
          [0, -5],
          [6, -2],
          [-3, 2],
          [4, 2],
        ] as const)
          g.circle(x + dx, y + dy, 5.5);
        g.fill(c.accent);
        g.ellipse(x + 11, y - 3, 3.5, 4.5).fill(0x3a3230);
        g.rect(x - 6, y + 3, 2, 6)
          .rect(x + 4, y + 3, 2, 6)
          .fill(0x3a3230);
      }
      for (const [u, v] of [spots[1], spots[2], spots[4]] as [number, number][]) {
        const [x, y] = P(u, v);
        for (let k = -1; k <= 1; k++) g.moveTo(x + k * 5, y + 6).lineTo(x + k * 7, y - 4);
        g.stroke({ width: 2, color: c.dark, alpha: 0.8, cap: 'round' });
      }
      break;
    }
    case 'fields':
      for (const v of [-0.66, -0.5, 0.46, 0.62]) {
        const y = v * R;
        const half = (R - Math.abs(y)) * 0.85;
        g.moveTo(-half, y).bezierCurveTo(-half / 3, y - 4, half / 3, y + 4, half, y);
        g.stroke({ width: 2, color: c.accent, alpha: 0.8 });
        for (let x = -half + 6; x < half - 4; x += 9) {
          g.ellipse(x, y - 4, 2, 4.5).fill({ color: c.light, alpha: 0.95 });
          g.ellipse(x + 1, y - 4, 1, 3.5).fill({ color: c.accent, alpha: 0.5 });
        }
      }
      break;
    case 'hills':
      for (const v of [-0.68, -0.56, -0.44, 0.44, 0.56]) {
        const y = v * R;
        const half = (R - Math.abs(y)) * 0.6;
        const off = Math.round(v * 100) % 2 ? 8 : 0;
        for (let x = -half + off; x < half - 16; x += 20) {
          g.roundRect(x + 1.5, y - 4, 18, 11, 1.5).fill({ color: 0x000000, alpha: 0.2 });
          g.roundRect(x, y - 6, 18, 11, 1.5).fill(c.dark);
          g.rect(x + 1, y - 6, 16, 2.5).fill({ color: c.accent, alpha: 0.5 });
        }
      }
      break;
    case 'mountains':
      for (const [u, v, s] of [
        [-0.32, -0.42, 1.15],
        [0.3, -0.46, 1],
        [0.05, 0.56, 0.8],
      ] as const) {
        const [x, y] = P(u, v);
        const w = 26 * s;
        const h = 30 * s;
        g.poly([x - w, y + h / 2, x + w, y + h / 2, x, y - h / 2]).fill(c.dark);
        g.poly([x, y - h / 2, x + w, y + h / 2, x + w * 0.15, y + h / 2]).fill({
          color: 0x000000,
          alpha: 0.18,
        });
        g.poly([
          x - w * 0.33,
          y - h / 2 + h * 0.33,
          x + w * 0.33,
          y - h / 2 + h * 0.33,
          x,
          y - h / 2,
        ]).fill(c.accent);
      }
      break;
    case 'desert': {
      for (const v of [-0.6, -0.45, 0.5]) {
        const y = v * R;
        const half = (R - Math.abs(y)) * 0.75;
        g.moveTo(-half, y).quadraticCurveTo(0, y - 10, half, y);
        g.stroke({ width: 3, color: c.dark, alpha: 0.45 });
      }
      const [x, y] = P(0.45, 0.42);
      g.ellipse(x + 6, y + 14, 9, 3).fill({ color: 0x000000, alpha: 0.18 });
      g.roundRect(x - 3, y - 12, 6, 26, 3).fill(c.accent);
      g.roundRect(x - 11, y - 6, 5, 10, 2.5).fill(c.accent);
      g.roundRect(x + 6, y - 9, 5, 9, 2.5).fill(c.accent);
      break;
    }
    case 'sea':
      for (const [u, v] of spots) {
        const [x, y] = P(u, v);
        g.moveTo(x - 14, y).quadraticCurveTo(x - 7, y - 7, x, y);
        g.quadraticCurveTo(x + 7, y - 7, x + 14, y);
      }
      g.stroke({ width: 2.4, color: c.accent, alpha: 0.5, cap: 'round' });
      break;
    case 'gold': {
      // a river with nuggets on its banks
      const river = () =>
        g
          .moveTo(-R * 0.1, -R * 0.85)
          .bezierCurveTo(-R * 0.7, -R * 0.1, R * 0.6, 0, R * 0.2, R * 0.85);
      river().stroke({ width: 26, color: c.accent });
      river().stroke({ width: 19, color: theme.terrain.sea.light });
      for (const [u, v] of spots) {
        const [x, y] = P(u, v);
        g.poly([x - 7, y + 5, x - 3, y - 5, x + 5, y - 6, x + 8, y + 5])
          .fill(c.light)
          .stroke({ width: 1.6, color: c.dark });
      }
      break;
    }
    case 'unknown':
      // rolling mist
      for (const v of [-0.6, -0.3, 0, 0.3, 0.6]) {
        const y = v * R;
        const half = (R - Math.abs(y) * 0.55) * 0.75;
        g.ellipse((rnd() - 0.5) * 30, y, half, 15).fill({ color: c.light, alpha: 0.45 });
        g.moveTo(-half * 0.7, y + 4).quadraticCurveTo(0, y - 12, half * 0.7, y + 2);
        g.stroke({ width: 3, color: c.accent, alpha: 0.6, cap: 'round' });
      }
      break;
  }
}

function tokenTexture(pk: Packer, theme: Theme, n: number, underline: boolean): Baked {
  const r = theme.token.radius * theme.hexRadius;
  const t = theme.token;
  const c = new Container();
  const g = new Graphics();
  g.ellipse(4, 5, r, r * 0.95).fill({ color: theme.shadow.color, alpha: 0.35 });
  const face = new FillGradient({
    type: 'radial',
    center: { x: 0.38, y: 0.35 },
    innerRadius: 0,
    outerCenter: { x: 0.5, y: 0.5 },
    outerRadius: 0.62,
    colorStops: [
      { offset: 0, color: 0xfffaf0 },
      { offset: 0.7, color: t.face },
      { offset: 1, color: 0xdccfae },
    ],
    textureSpace: 'local',
  });
  g.circle(0, 0, r).fill(face);
  g.circle(0, 0, r).stroke({ width: 2, color: t.rim });
  g.circle(0, 0, r - 4).stroke({ width: 1, color: t.rim, alpha: 0.5 });
  c.addChild(g);
  const ink = n === 6 || n === 8 ? t.hot : t.ink;
  const label = new Text({
    text: String(n),
    style: { fontFamily: theme.type.display, fontSize: r * 1.05, fontWeight: 'bold', fill: ink },
  });
  label.anchor.set(0.5);
  label.y = -r * 0.14;
  c.addChild(label);
  // read from the other side 6 and 9 trade places: the line says which way is down
  if (underline && (n === 6 || n === 9))
    g.roundRect(-r * 0.27, r * 0.27, r * 0.54, r * 0.08, r * 0.04).fill(ink);
  const dots = new Graphics();
  const k = pipsFor(n);
  for (let i = 0; i < k; i++) dots.circle((i - (k - 1) / 2) * 6.5, r * 0.55, 2.4);
  dots.fill(ink);
  c.addChild(dots);
  return pk.add(c, 3);
}

function pieceTexture(pk: Packer, theme: Theme, seat: number, kind: 'settlement' | 'city'): Baked {
  const p = theme.players[seat] as Theme['players'][number];
  const g = new Graphics();
  const outline = { width: 1.4, color: 0x1a120c, alpha: 0.85 };
  const patternInk = p.pattern === 'plain' ? p.dark : 0xffffff;
  if (kind === 'settlement') {
    g.ellipse(7, 1, 20, 6).fill({ color: theme.shadow.color, alpha: 0.33 });
    // right side wall and roof side (away from the light)
    g.poly([9, 0, 16, -5, 16, -19, 9, -15]).fill(p.dark).stroke(outline);
    g.poly([-3, -29, 4, -34, 18, -20, 11, -15]).fill(p.light).stroke(outline);
    g.poly([-13, 0, 9, 0, 9, -15, -2, -28, -13, -15]).fill(p.color).stroke(outline);
    patternRect(g, p.pattern, -11, -14, 7, -1, patternInk);
    g.roundRect(-5, -9, 6, 9, 1).fill({ color: 0x2a1a10, alpha: 0.8 });
    g.moveTo(-12, -16).lineTo(-2, -27).stroke({ width: 1.5, color: 0xffffff, alpha: 0.5 });
  } else {
    g.ellipse(9, 1, 27, 7).fill({ color: theme.shadow.color, alpha: 0.33 });
    // house part
    g.poly([18, 0, 24, -4, 24, -16, 18, -13]).fill(p.dark).stroke(outline);
    g.poly([6, -26, 12, -30, 25, -17, 19, -13]).fill(p.light).stroke(outline);
    g.poly([-2, 0, 18, 0, 18, -13, 7, -25, -2, -15]).fill(p.color).stroke(outline);
    patternRect(g, p.pattern, 0, -12, 16, -1, patternInk);
    // tower
    g.poly([-4, 0, 2, -4, 2, -40, -4, -36]).fill(p.dark).stroke(outline);
    g.rect(-20, -36, 16, 36).fill(p.color).stroke(outline);
    g.poly([-20, -36, -4, -36, 2, -40, -14, -40]).fill(p.light).stroke(outline);
    for (const x of [-20, -14, -8]) g.rect(x, -43, 4, 5).fill(p.color).stroke(outline);
    patternRect(g, p.pattern, -18, -34, -6, -2, patternInk);
    g.roundRect(-15, -12, 6, 12, 1).fill({ color: 0x2a1a10, alpha: 0.8 });
    g.moveTo(-19, -35).lineTo(-19, -2).stroke({ width: 1.5, color: 0xffffff, alpha: 0.45 });
  }
  return pk.add(g, 3, 1.5);
}

function robberTexture(pk: Packer, theme: Theme): Baked {
  const g = new Graphics();
  const b = theme.robber;
  g.ellipse(0, 0, 15, 5.5).fill(b.body);
  g.poly([-13, -2, 13, -2, 7, -24, -7, -24]).fill(b.body);
  g.ellipse(0, -26, 9, 4).fill(b.body);
  g.circle(0, -36, 9).fill(b.body);
  g.circle(-3, -39, 3).fill({ color: b.light, alpha: 0.9 });
  g.moveTo(-9, -4).lineTo(-5, -22).stroke({ width: 3, color: b.light, alpha: 0.6, cap: 'round' });
  return pk.add(g, 3);
}

function shadowTexture(pk: Packer, theme: Theme): Baked {
  const g = new Graphics();
  for (let i = 0; i < 6; i++)
    g.ellipse(0, 0, 18 - i * 2, 7 - i * 0.7).fill({ color: theme.shadow.color, alpha: 0.07 });
  return pk.add(g);
}

function cardTexture(pk: Packer, theme: Theme, res: Resource | 'dev'): Baked {
  const g = new Graphics();
  const color = res === 'dev' ? 0x5b3a6e : theme.resource[res].color;
  g.roundRect(-14 + 2, -19 + 3, 28, 38, 4).fill({ color: 0x000000, alpha: 0.3 });
  g.roundRect(-14, -19, 28, 38, 4).fill(0xf7efdc).stroke({ width: 1, color: 0x9c8a66 });
  g.roundRect(-11, -16, 22, 32, 3).fill(color);
  if (res !== 'dev') {
    const t =
      theme.terrain[
        res === 'wood'
          ? 'forest'
          : res === 'wool'
            ? 'pasture'
            : res === 'grain'
              ? 'fields'
              : res === 'brick'
                ? 'hills'
                : 'mountains'
      ];
    g.circle(0, 0, 7).fill({ color: t.light, alpha: 0.9 });
  } else {
    g.star(0, 0, 5, 7, 3).fill({ color: 0xf2d27a });
  }
  return pk.add(g, 3);
}

/** Width of a thrown die. */
export const DIE_SIZE = 56;
/** Its drawing has 48 units, as the one in the panels (`die` in src/ui/parts.ts): they look alike. */
export const DIE_UNIT = DIE_SIZE / 48;

/** A die without anything on it. */
export function blankDie(theme: Theme, look: { face: number; edge: number }): Graphics {
  const u = DIE_UNIT;
  const g = new Graphics();
  const rim = { width: 2.6 * u, color: theme.dice.pip };
  g.roundRect(-21 * u, -18 * u, 42 * u, 40 * u, 9 * u)
    .fill(look.edge)
    .stroke(rim);
  g.roundRect(-21 * u, -21.5 * u, 42 * u, 40 * u, 9 * u)
    .fill(look.face)
    .stroke(rim);
  return g;
}

function dieFace(pk: Packer, theme: Theme, n: number, look: Theme['dice']['red']): Baked {
  const u = DIE_UNIT;
  const g = blankDie(theme, look);
  const at = (x: number, y: number) => g.circle(x * 12 * u, (y * 11 - 1.5) * u, 4.2 * u);
  const layout: Record<number, [number, number][]> = {
    1: [[0, 0]],
    2: [
      [-1, -1],
      [1, 1],
    ],
    3: [
      [-1, -1],
      [0, 0],
      [1, 1],
    ],
    4: [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ],
    5: [
      [-1, -1],
      [1, -1],
      [0, 0],
      [-1, 1],
      [1, 1],
    ],
    6: [
      [-1, -1],
      [1, -1],
      [-1, 0],
      [1, 0],
      [-1, 1],
      [1, 1],
    ],
  };
  for (const [x, y] of layout[n] ?? []) at(x, y);
  g.fill(look.pip);
  return pk.add(g, 3);
}

/** Effect shapes are baked once and drawn as tinted sprites, so a burst costs one draw call. */
function fxTextures(pk: Packer, theme: Theme): FxTextures {
  const white = 0xffffff;
  const mote = new Graphics();
  for (let r = 16; r > 0; r -= 2) mote.circle(0, 0, r).fill({ color: white, alpha: 0.16 });
  const spark = new Graphics();
  spark.circle(0, 0, 7).fill({ color: white, alpha: 0.25 });
  spark.star(0, 0, 4, 16, 3.2).fill(white);
  const ring = new Graphics();
  ring.circle(0, 0, 56).stroke({ width: 12, color: white, alpha: 0.3 });
  ring.circle(0, 0, 56).stroke({ width: 5, color: white });
  const hex = new Graphics();
  const L = createLayout(theme.hexRadius);
  for (let i = 0; i < 9; i++)
    hex.poly(L.hexCorners(0.93 - i * 0.045)).stroke({
      width: 6,
      color: white,
      alpha: 0.95 * (1 - i / 9) ** 1.6,
      join: 'round',
    });
  hex.poly(L.hexCorners(0.95)).fill({ color: white, alpha: 0.22 });
  const gull = new Graphics();
  for (const [dy, color, width] of [
    [2.5, 0x5b6770, 3],
    [0, white, 4],
  ] as const)
    gull
      .moveTo(-22, dy - 5)
      .quadraticCurveTo(-10, dy - 13, 0, dy)
      .quadraticCurveTo(10, dy - 13, 22, dy - 5)
      .stroke({ width, color, cap: 'round', join: 'round' });
  const badge = new Graphics();
  badge.circle(2, 4, 34).fill({ color: theme.shadow.color, alpha: 0.35 });
  badge.circle(0, 0, 34).fill(theme.token.face).stroke({ width: 4, color: theme.token.rim });
  return {
    mote: pk.add(mote),
    spark: pk.add(spark),
    ring: pk.add(ring),
    hex: pk.add(hex),
    gull: pk.add(gull),
    badge: pk.add(badge),
  };
}

/** Tileable open water: soft blotches and short wave strokes. */
function waterTexture(renderer: Renderer, theme: Theme): Texture {
  const size = 512;
  const g = new Graphics();
  g.rect(0, 0, size, size).fill(theme.sea.water);
  const rnd = artRng(42);
  // shapes crossing an edge are repeated on the opposite side, so the tile has no seam
  const wrapped = (x: number, y: number, draw: (x: number, y: number) => void) => {
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) draw(x + dx, y + dy);
  };
  for (let i = 0; i < 90; i++) {
    const light = rnd() < 0.5;
    const rx = 18 + rnd() * 40;
    const color = light ? theme.sea.shallow : theme.sea.deep;
    wrapped(rnd() * size, rnd() * size, (x, y) =>
      g.ellipse(x, y, rx, rx * 0.45).fill({ color, alpha: 0.16 }),
    );
  }
  for (let i = 0; i < 46; i++) {
    wrapped(rnd() * size, rnd() * size, (x, y) =>
      g
        .moveTo(x - 9, y)
        .quadraticCurveTo(x - 4, y - 5, x, y)
        .quadraticCurveTo(x + 4, y - 5, x + 9, y)
        .stroke({ width: 1.6, color: theme.sea.crest, alpha: 0.28, cap: 'round' }),
    );
  }
  const frame = new Rectangle(0, 0, size, size);
  return renderer.generateTexture({ target: g, resolution: 1, frame });
}

/** Lets the browser run between baking steps, so start-up never blocks for long. */
export const yieldTask = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

/** An SVG hex tile as a board texture, or null when it did not load. */
async function hexIcon(id: 'tile-sea-plain' | 'tile-gold'): Promise<Baked | null> {
  const texture = await loadIcon(id, 2);
  return texture && { texture, anchor: { x: 0.5, y: 0.5 }, scale: 200 / texture.width };
}

export async function buildTextures(
  renderer: Renderer,
  theme: Theme,
  modules: {
    readonly expansion: boolean;
    readonly sea: boolean;
    readonly seats: number;
    /** Marks which way 6 and 9 stand, for a board that is read from every side. */
    readonly underline?: boolean;
  },
): Promise<TextureSet> {
  const pk = new Packer();
  // art files first; code-drawn textures are baked only for what failed to load
  const none = Promise.resolve(null);
  const [core, exp, seaFiles, guests] = await Promise.all([
    loadAtlas('core', modules.sea),
    modules.expansion ? loadAtlas('expansion', modules.sea) : none,
    modules.sea ? loadAtlas('sea', true) : none,
    modules.seats > GAME_SEATS ? loadAtlas('guests', modules.sea) : none,
  ]);
  const pieces = { ...core, ...guests };
  const terrain = {} as Record<Terrain, Baked[]>;
  for (const t of SEA_TERRAINS) terrain[t] = [];
  const files: Partial<Record<Terrain, Baked | null>> = {};
  if (modules.sea) {
    files.unknown = seaFiles?.['sea.fog'] ?? null;
    files.sea = await hexIcon('tile-sea-plain');
    files.gold = await hexIcon('tile-gold');
  }
  for (const t of modules.sea ? [...TERRAINS, ...SEA_TERRAINS] : TERRAINS) {
    const file = files[t] ?? core?.[`tile.${t}`];
    if (file) {
      terrain[t] = [file];
      continue;
    }
    terrain[t] = [];
    for (const v of [0, 1]) {
      terrain[t].push(terrainTexture(pk, theme, t, v));
      await yieldTask();
    }
  }
  const token: Record<number, Baked> = {};
  for (const n of [2, 3, 4, 5, 6, 8, 9, 10, 11, 12])
    token[n] = tokenTexture(pk, theme, n, modules.underline ?? false);
  await yieldTask();
  const card = {} as Record<Resource | 'dev', Baked>;
  for (const r of [...RESOURCES, 'dev'] as const) card[r] = cardTexture(pk, theme, r);
  const seats = theme.players.slice(0, modules.seats);
  const settlement = seats.map(
    (_, i) => pieces[`settlement.${i}`] ?? pieceTexture(pk, theme, i, 'settlement'),
  );
  const city = seats.map((_, i) => pieces[`city.${i}`] ?? pieceTexture(pk, theme, i, 'city'));
  await yieldTask();
  const robber = core?.['robber'] ?? robberTexture(pk, theme);
  const shadow = shadowTexture(pk, theme);
  const faces = (look: Theme['dice']['red']) =>
    [1, 2, 3, 4, 5, 6].map((n) => dieFace(pk, theme, n, look));
  const white = faces(theme.dice);
  const red = faces(theme.dice.red);
  const fx = fxTextures(pk, theme);
  await yieldTask();
  const x = await buildExpansionTextures(pk, theme, exp && { ...exp, ...guests }, seats.length);
  const sea = modules.sea
    ? await buildSeaTextures(pk, theme, seaFiles && { ...seaFiles, ...guests }, seats.length)
    : null;
  const harborIcon: Partial<Record<Resource, Texture>> = {};
  await Promise.all(
    RESOURCES.map(async (r) => {
      const icon = await loadIcon(`icon-${r}`);
      if (icon) harborIcon[r] = icon;
    }),
  );
  const set: TextureSet = {
    terrain,
    token,
    settlement,
    city,
    robber,
    shadow,
    card,
    dieFace: white,
    dieRed: red,
    harborIcon,
    x,
    sea,
    fx,
    // the sea repeats, which an atlas frame cannot do
    water: waterTexture(renderer, theme),
  };
  set.atlases = await pk.flush(renderer, { mipmaps: modules.sea });
  return set;
}
