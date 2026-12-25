import { Container, Graphics, GraphicsPath, Sprite, Text } from 'pixi.js';
import type { PlayerId, SeaMap } from '../engine';
import type { Tweener } from './fx';
import type { Layout } from './layout';
import type { Baked } from './textures';
import type { SeaTextures } from './seaArt';
import { DEFAULT_THEME, EMBLEMS, type Theme } from './theme';

const WHITE = DEFAULT_THEME.fx.white;

/** Public facts of the seafaring module (part of both GameState and PlayerView). */
export interface SeaRender {
  readonly ships: readonly (PlayerId | null)[];
  readonly pirate: number;
  readonly home: readonly (readonly string[])[];
  readonly bonus: readonly (readonly string[])[];
}

const make = (b: Baked): Sprite => {
  const s = new Sprite(b.texture);
  s.anchor.set(b.anchor.x, b.anchor.y);
  s.scale.set(b.scale);
  return s;
};

/** The seat's pattern as small marks along a stick from (sx, sy) to (ex, ey). */
export function seatMarks(
  g: Graphics,
  p: Theme['players'][number],
  sx: number,
  sy: number,
  ex: number,
  ey: number,
  half = 4,
): void {
  if (p.pattern === 'plain') return;
  const len = Math.hypot(ex - sx, ey - sy);
  const ux = (ex - sx) / len;
  const uy = (ey - sy) / len;
  const nx = -uy;
  const ny = ux;
  for (let d = 8; d < len - 6; d += 8) {
    const x = sx + ux * d;
    const y = sy + uy * d;
    if (p.pattern === 'dots') {
      g.circle(x, y, 1.6);
      continue;
    }
    if (p.pattern === 'waves' || p.pattern === 'bands') {
      // straight across, or bent in the middle: neither is the slant of the stripes
      const bend = p.pattern === 'waves' ? 3.4 : 0;
      g.moveTo(x - nx * half, y - ny * half);
      if (bend > 0) g.lineTo(x + ux * bend, y + uy * bend);
      g.lineTo(x + nx * half, y + ny * half);
      continue;
    }
    for (const k of p.pattern === 'hatch' ? [1, -1] : [1])
      g.moveTo(x - k * ux * 3 - nx * half, y - k * uy * 3 - ny * half).lineTo(
        x + k * ux * 3 + nx * half,
        y + k * uy * 3 + ny * half,
      );
  }
  if (p.pattern === 'dots') g.fill({ color: WHITE, alpha: 0.7 });
  else if (p.pattern === 'bands') g.stroke({ width: 2.4, color: p.dark, alpha: 0.75 });
  else g.stroke({ width: 1.3, color: WHITE, alpha: 0.6 });
}

/** Ships, pirate and island markers. Draws the public sea facts and animates their changes. */
export class SeaLayer {
  /** Sea lanes under the ships: they show which edge a ship is on, and whose it is. */
  readonly lanes = new Graphics();
  readonly markers = new Container();
  readonly pirateLayer = new Container();
  private readonly ships = new Map<number, { owner: PlayerId; sprite: Sprite }>();
  private readonly pirate: Sprite;
  private pirateHex = -1;
  private shown: SeaRender | null = null;

  constructor(
    private readonly map: SeaMap,
    private readonly L: Layout,
    private readonly theme: Theme,
    private readonly tex: SeaTextures,
    private readonly tween: Tweener,
    /** Shared with the buildings, so pieces overlap by depth. */
    private readonly pieces: Container,
    private readonly fx: Container,
  ) {
    this.pirate = make(tex.pirate);
    this.pirateLayer.addChild(this.pirate);
  }

  sync(sea: SeaRender): void {
    for (const [e, s] of this.ships) {
      if (sea.ships[e] === s.owner) continue;
      s.sprite.destroy();
      this.ships.delete(e);
    }
    sea.ships.forEach((o, e) => {
      if (o !== null && !this.ships.has(e)) this.addShip(e, o);
    });
    this.drawLanes();
    if (sea.pirate !== this.pirateHex) this.setPirate(sea.pirate);
    if (this.shown?.bonus !== sea.bonus || this.shown.home !== sea.home) this.drawMarkers(sea);
    this.shown = sea;
  }

  // ---------- ships ----------

  private shipSpot(e: number): { x: number; y: number } {
    const { x, y } = this.L.edge(e);
    return { x, y: y + 16 };
  }

  private addShip(e: number, owner: PlayerId): Sprite {
    const s = make(this.tex.ship[owner] as Baked);
    const p = this.shipSpot(e);
    s.position.set(p.x, p.y);
    // just under a building on the same line
    s.zIndex = this.L.edge(e).y - 0.3;
    this.pieces.addChild(s);
    this.ships.set(e, { owner, sprite: s });
    return s;
  }

  private drawLanes(): void {
    const g = this.lanes.clear();
    for (const [e, { owner }] of this.ships) {
      const { a, b } = this.L.edge(e);
      const p = this.theme.players[owner] as Theme['players'][number];
      const at = (k: number) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
      const s = at(0.1);
      const t = at(0.9);
      const line = (width: number, color: number, alpha: number) =>
        g.moveTo(s.x, s.y).lineTo(t.x, t.y).stroke({ width, color, alpha, cap: 'round' });
      line(16, WHITE, 0.35);
      line(11, this.theme.sea.lane, 0.85);
      line(8, p.color, 1);
      seatMarks(g, p, s.x, s.y, t.x, t.y, 3);
    }
  }

  async shipBuilt(owner: PlayerId, e: number): Promise<void> {
    if (this.ships.has(e)) return;
    const s = this.addShip(e, owner);
    const { x, y } = s.position;
    // slides in from open water rather than dropping like a building
    await this.tween.run(
      this.theme.motion.ms.launch,
      (k) => {
        s.position.set(x - (1 - k) * this.theme.motion.go.launch, y - (1 - k) * 8);
        s.rotation = Math.sin(k * Math.PI * 2) * 0.09 * (1 - k);
        s.alpha = Math.min(1, k * 2.5);
      },
      this.theme.motion.ease.arrive,
    );
    this.drawLanes();
  }

  async shipMoved(owner: PlayerId, from: number, to: number): Promise<void> {
    const old = this.ships.get(from);
    old?.sprite.destroy();
    this.ships.delete(from);
    this.drawLanes();
    const s = this.addShip(to, owner);
    const a = this.shipSpot(from);
    const b = this.shipSpot(to);
    const z = s.zIndex;
    s.zIndex = 1e6;
    await this.sail(s, a, b);
    s.zIndex = z;
    this.drawLanes();
  }

  /** Glides with a gentle roll, leaving a fading wake. */
  private async sail(
    s: Sprite,
    a: { x: number; y: number },
    b: { x: number; y: number },
  ): Promise<void> {
    const wake = new Graphics();
    if (!this.tween.reduced) this.fx.addChild(wake);
    await this.tween.run(
      this.theme.motion.ms.sail,
      (k) => {
        const x = a.x + (b.x - a.x) * k;
        const y = a.y + (b.y - a.y) * k;
        s.position.set(x, y - Math.abs(Math.sin(k * Math.PI * 4)) * 4);
        s.rotation = Math.sin(k * Math.PI * 4) * 0.06;
        const back = Math.max(0, k - 0.3);
        wake
          .clear()
          .moveTo(a.x + (b.x - a.x) * back, a.y + (b.y - a.y) * back)
          .lineTo(x, y)
          .stroke({ width: 7, color: WHITE, alpha: 0.4 * (1 - k), cap: 'round' });
      },
      this.theme.motion.ease.glide,
    );
    s.rotation = 0;
    s.position.set(b.x, b.y);
    wake.destroy();
  }

  // ---------- pirate ----------

  private pirateSpot(h: number): { x: number; y: number } {
    const { x, y } = this.L.hex(h);
    return { x, y: y + this.theme.hexRadius * 0.34 };
  }

  private setPirate(h: number): void {
    const p = this.pirateSpot(h);
    this.pirate.position.set(p.x, p.y);
    this.pirateHex = h;
  }

  async pirateMoved(h: number): Promise<void> {
    const from = this.pirateSpot(this.pirateHex < 0 ? h : this.pirateHex);
    this.pirateHex = h;
    await this.sail(this.pirate, from, this.pirateSpot(h));
  }

  // ---------- island bonus ----------

  /** The medallion sits on the island's top hex, clear of the number and of every corner. */
  private markerSpot(island: string): { x: number; y: number } {
    let best = { x: 0, y: Infinity };
    this.map.tiles.forEach((t, h) => {
      const p = this.L.hex(h);
      if (t.island === island && (p.y < best.y - 1 || (p.y < best.y + 1 && p.x < best.x))) best = p;
    });
    return { x: best.x, y: best.y - this.theme.hexRadius * 0.52 };
  }

  /** Islands that still pay, or paid, someone; everyone's home islands need no marker. */
  private drawMarkers(sea: SeaRender): void {
    this.markers.removeChildren().forEach((c) => c.destroy({ children: true }));
    const ids = [...new Set(this.map.tiles.flatMap((t) => (t.island === null ? [] : [t.island])))];
    for (const id of ids) {
      if (sea.home.every((mine) => mine.includes(id))) continue;
      const p = this.markerSpot(id);
      const c = new Container();
      c.position.set(p.x, p.y);
      c.label = id;
      c.addChild(make(this.tex.marker));
      // a flag per seat that already took the bonus
      const got = sea.bonus.flatMap((list, seat) => (list.includes(id) ? [seat] : []));
      got.forEach((seat, i) => {
        const x = (i - (got.length - 1) / 2) * 19;
        const col = this.theme.players[seat] as Theme['players'][number];
        const g = new Graphics();
        g.circle(x, 25, 9).fill(col.color).stroke({ width: 2, color: this.theme.harbor.badge });
        const e = new Graphics().path(new GraphicsPath(EMBLEMS[col.emblem])).fill(col.on);
        e.scale.set(0.45);
        e.position.set(x - 9, 25 - 9);
        c.addChild(g, e);
      });
      this.markers.addChild(c);
    }
  }

  /** The points rise from the new settlement at `p`, and the island's medallion answers. */
  async bonus(
    sea: SeaRender,
    island: string,
    points: number,
    p: { x: number; y: number },
  ): Promise<void> {
    this.drawMarkers(sea);
    this.shown = { ...sea };
    if (this.tween.reduced) return;
    const marker = this.markers.children.find((c) => c.label === island);
    const grow = Math.max(1, 0.6 / (this.fx.parent?.scale.x ?? 1));
    const ring = new Graphics();
    const label = new Text({
      text: `+${points}`,
      style: {
        fontFamily: this.theme.type.display,
        fontSize: 64,
        fontWeight: 'bold',
        fill: this.theme.highlight.color,
        stroke: { color: this.theme.token.ink, width: 8 },
      },
    });
    label.anchor.set(0.5);
    label.scale.set(grow);
    this.fx.addChild(ring, label);
    await this.tween.run(
      this.theme.motion.ms.gain,
      (k) => {
        ring
          .clear()
          .circle(p.x, p.y, (24 + k * 90) * grow)
          .stroke({
            width: (8 * (1 - k) + 1) * grow,
            color: this.theme.highlight.color,
            alpha: 1 - k,
          });
        marker?.scale.set(1 + Math.sin(k * Math.PI) * 0.5);
        label.position.set(p.x, p.y - (40 + k * 60) * grow);
        label.alpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      },
      this.theme.motion.ease.arrive,
    );
    ring.destroy();
    label.destroy();
  }
}
