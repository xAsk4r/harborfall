import { Graphics } from 'pixi.js';
import type { Packer, Baked } from './textures';
import { patternRect, yieldTask } from './textures';
import type { Theme } from './theme';

export type TrackKey = 'commerce' | 'council' | 'academy';
export type OmenKey = 'sail' | TrackKey;
export type CommodityKey = 'fabric' | 'ingot' | 'scroll';

export interface ExpansionTextures {
  /** [seat][level - 1] */
  knight: Baked[][];
  glow: Baked;
  rampart: Baked;
  capital: Record<TrackKey, Baked>;
  caravan: Baked;
  disc: Baked;
  ship: Baked;
  omen: Record<OmenKey, Baked>;
  boonCard: Record<TrackKey, Baked>;
  commodityCard: Record<CommodityKey, Baked>;
}

const OUTLINE = { width: 1.4, color: 0x1a120c, alpha: 0.85 };

/** A pawn-like knight: helmet, shield with level marks, the seat's color and pattern. */
function knight(pk: Packer, theme: Theme, seat: number, level: number): Baked {
  const p = theme.players[seat] as Theme['players'][number];
  const g = new Graphics();
  const s = 0.9 + level * 0.08;
  g.ellipse(5 * s, 1, 17 * s, 6 * s).fill({ color: theme.shadow.color, alpha: 0.35 });
  // round base
  g.ellipse(0, 0, 14 * s, 5.5 * s)
    .fill(p.dark)
    .stroke(OUTLINE);
  g.ellipse(0, -2.5 * s, 14 * s, 5.5 * s)
    .fill(p.color)
    .stroke(OUTLINE);
  // body: a tapered column, darker side away from the light
  g.poly([-8 * s, -3 * s, 8 * s, -3 * s, 5 * s, -24 * s, -5 * s, -24 * s])
    .fill(p.color)
    .stroke(OUTLINE);
  g.poly([3 * s, -3 * s, 8 * s, -3 * s, 5 * s, -24 * s, 2 * s, -24 * s]).fill({
    color: p.dark,
    alpha: 0.85,
  });
  patternRect(
    g,
    p.pattern,
    -6 * s,
    -20 * s,
    2 * s,
    -5 * s,
    p.pattern === 'plain' ? p.dark : 0xffffff,
  );
  // helmet with a visor slit and a plume
  g.circle(0, -30 * s, 8.5 * s)
    .fill(0xc9ccd2)
    .stroke(OUTLINE);
  g.rect(-6 * s, -31 * s, 12 * s, 2.4 * s).fill(0x2a2a2e);
  g.circle(-3 * s, -33 * s, 2.6 * s).fill({ color: 0xffffff, alpha: 0.7 });
  g.moveTo(0, -38 * s)
    .quadraticCurveTo(7 * s, -46 * s, 12 * s, -40 * s)
    .stroke({ width: 3.2 * s, color: p.light, cap: 'round' });
  // shield on the light side, one gold mark per level
  g.roundRect(-15 * s, -22 * s, 11 * s, 14 * s, 3 * s)
    .fill(0xf4ead2)
    .stroke(OUTLINE);
  for (let i = 0; i < level; i++) g.circle(-9.5 * s, (-19 + i * 4.3) * s, 1.7 * s).fill(0xb8860b);
  g.moveTo(-7 * s, -4 * s)
    .lineTo(-4 * s, -23 * s)
    .stroke({ width: 1.4, color: 0xffffff, alpha: 0.45 });
  return pk.add(g, 3);
}

function glow(pk: Packer, theme: Theme): Baked {
  const g = new Graphics();
  for (let i = 0; i < 5; i++)
    g.ellipse(0, 0, 22 - i * 2.5, 8 - i).fill({ color: theme.highlight.color, alpha: 0.16 });
  return pk.add(g);
}

/** A low ring of stones that sits under a city. */
function rampart(pk: Packer, theme: Theme): Baked {
  const g = new Graphics();
  g.ellipse(6, 3, 34, 12).fill({ color: theme.shadow.color, alpha: 0.3 });
  g.ellipse(0, 0, 33, 12).fill(0x6f6a62).stroke(OUTLINE);
  g.ellipse(0, -4, 33, 12).fill(0x9b958a).stroke(OUTLINE);
  g.ellipse(0, -4, 24, 7.5).fill(0x6f6a62);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const x = Math.cos(a) * 28.5;
    const y = -4 + Math.sin(a) * 10;
    g.roundRect(x - 3.2, y - 2.2, 6.4, 4.4, 1.2);
  }
  g.stroke({ width: 0.8, color: 0x4b463f, alpha: 0.9 });
  g.ellipse(-4, -9, 20, 4).stroke({ width: 1.4, color: 0xffffff, alpha: 0.35 });
  return pk.add(g, 3);
}

/** A tall tower in the track's color with a pennant: the capital (metropolis) of a track. */
function capital(pk: Packer, theme: Theme, track: TrackKey): Baked {
  const c = theme.tracks[track];
  const g = new Graphics();
  g.ellipse(6, 1, 15, 5).fill({ color: theme.shadow.color, alpha: 0.33 });
  g.poly([4, 0, 9, -3, 9, -50, 4, -47]).fill(c.dark).stroke(OUTLINE);
  g.rect(-9, -47, 13, 47).fill(c.color).stroke(OUTLINE);
  // stone courses
  for (let y = -40; y < 0; y += 8) g.moveTo(-9, y).lineTo(4, y);
  g.stroke({ width: 0.8, color: c.dark, alpha: 0.7 });
  g.poly([-12, -47, 12, -47, 0, -64]).fill(c.light).stroke(OUTLINE);
  g.moveTo(0, -64).lineTo(0, -76).stroke({ width: 1.6, color: 0x3e2414 });
  g.poly([0, -76, 13, -72, 0, -68]).fill(c.color).stroke({ width: 1, color: 0x1a120c });
  g.roundRect(-5, -10, 6, 10, 1).fill({ color: 0x2a1a10, alpha: 0.85 });
  g.moveTo(-8, -46).lineTo(-8, -2).stroke({ width: 1.4, color: 0xffffff, alpha: 0.45 });
  return pk.add(g, 3);
}

/** The caravan (merchant): a robed trader with a pack, neutral colors; the base shows the holder. */
function caravan(pk: Packer, theme: Theme): Baked {
  const g = new Graphics();
  g.ellipse(5, 1, 14, 5).fill({ color: theme.shadow.color, alpha: 0.35 });
  g.poly([-9, 0, 9, 0, 5, -24, -5, -24]).fill(0x7a4f2a).stroke(OUTLINE);
  g.poly([2, 0, 9, 0, 5, -24, 1, -24]).fill({ color: 0x4e3018, alpha: 0.8 });
  // pack on the back
  g.roundRect(5, -24, 9, 12, 3).fill(0xc9a46a).stroke(OUTLINE);
  g.circle(0, -29, 6).fill(0xe0b98f).stroke(OUTLINE);
  // wide hat
  g.ellipse(0, -33, 10, 3).fill(0x3e2414).stroke(OUTLINE);
  g.roundRect(-4.5, -40, 9, 7, 2).fill(0x3e2414);
  // staff
  g.moveTo(-11, 2).lineTo(-8, -38).stroke({ width: 2, color: 0x5a3a22, cap: 'round' });
  g.moveTo(-6, -3).lineTo(-3, -23).stroke({ width: 1.3, color: 0xffffff, alpha: 0.4 });
  return pk.add(g, 3);
}

/** White disc; tinted at runtime to show who holds a piece. */
function disc(pk: Packer): Baked {
  const g = new Graphics();
  g.ellipse(0, 0, 16, 6).fill(0xffffff).stroke({ width: 1.4, color: 0x1a120c, alpha: 0.8 });
  return pk.add(g, 3);
}

/** The raiders' longship: dark hull, striped red sail, a row of shields. */
function ship(pk: Packer, theme: Theme): Baked {
  const g = new Graphics();
  g.ellipse(6, 6, 34, 6).fill({ color: theme.shadow.color, alpha: 0.35 });
  g.moveTo(-34, -10)
    .quadraticCurveTo(-30, 4, -18, 4)
    .lineTo(18, 4)
    .quadraticCurveTo(30, 4, 34, -10)
    .lineTo(26, -6)
    .lineTo(-26, -6)
    .closePath()
    .fill(0x4a2c18)
    .stroke(OUTLINE);
  // curled prow and stern
  g.moveTo(-26, -6)
    .quadraticCurveTo(-38, -16, -32, -24)
    .stroke({ width: 3, color: 0x4a2c18, cap: 'round' });
  g.moveTo(26, -6)
    .quadraticCurveTo(38, -16, 32, -24)
    .stroke({ width: 3, color: 0x4a2c18, cap: 'round' });
  for (let x = -20; x <= 20; x += 8)
    g.circle(x, -3, 3.4)
      .fill(x % 16 === 0 ? 0xb3261e : 0xe7d8b0)
      .stroke({ width: 0.8, color: 0x1a120c });
  g.moveTo(0, -6).lineTo(0, -46).stroke({ width: 2.4, color: 0x3e2414 });
  g.poly([-18, -42, 18, -42, 15, -14, -15, -14]).fill(0xb3261e).stroke(OUTLINE);
  for (const y of [-34, -24]) g.rect(-16.5, y, 33, 4).fill({ color: 0xf3ead2, alpha: 0.85 });
  g.moveTo(-17, -41).lineTo(-14, -15).stroke({ width: 1.2, color: 0xffffff, alpha: 0.4 });
  return pk.add(g, 3);
}

/** Event (omen) die faces: a ship, or a city gate in a track's color. */
function omenFace(pk: Packer, theme: Theme, face: OmenKey): Baked {
  const g = new Graphics();
  const s = 28;
  g.roundRect(-s, -s, 2 * s, 2 * s, 10).fill(0x2f3a45);
  g.roundRect(-s + 2, -s + 2, 2 * s - 6, 2 * s - 6, 9).fill(0x46586a);
  if (face === 'sail') {
    g.moveTo(-17, 4)
      .quadraticCurveTo(-14, 13, -7, 13)
      .lineTo(7, 13)
      .quadraticCurveTo(14, 13, 17, 4)
      .closePath()
      .fill(0x0d0d0d);
    g.moveTo(0, 6).lineTo(0, -16).stroke({ width: 2.2, color: 0x0d0d0d });
    g.poly([-10, -14, 10, -14, 8, 2, -8, 2]).fill(0x0d0d0d);
  } else {
    const c = theme.tracks[face];
    g.rect(-14, -6, 28, 20).fill(c.color).stroke({ width: 1.4, color: 0x1a120c });
    for (const x of [-14, -6, 2, 10]) g.rect(x, -11, 4, 5).fill(c.color);
    g.moveTo(-6, 14).lineTo(-6, 4).arc(0, 4, 6, Math.PI, 0).lineTo(6, 14).fill(0x1a120c);
    g.rect(-14, -6, 28, 3).fill({ color: 0xffffff, alpha: 0.3 });
  }
  return pk.add(g, 3);
}

/** A face-down progress card in its deck's color (it flies to players who draw one). */
function boonCard(pk: Packer, theme: Theme, track: TrackKey): Baked {
  const c = theme.tracks[track];
  const g = new Graphics();
  g.roundRect(-12, -16, 28, 38, 4).fill({ color: 0x000000, alpha: 0.3 });
  g.roundRect(-14, -19, 28, 38, 4).fill(c.color).stroke({ width: 1.2, color: 0x1a120c });
  g.roundRect(-10, -15, 20, 30, 3).stroke({ width: 1.4, color: 0xf3ead2, alpha: 0.9 });
  g.star(0, 0, 4, 7, 3).fill(0xf3ead2);
  return pk.add(g, 3);
}

/** Commodity cards are taller, darker parchment with a stamped seal, unlike resource cards. */
function commodityCard(pk: Packer, theme: Theme, k: CommodityKey): Baked {
  const color = theme.commodity[k];
  const g = new Graphics();
  g.roundRect(-12, -16, 28, 38, 4).fill({ color: 0x000000, alpha: 0.3 });
  g.roundRect(-14, -19, 28, 38, 4).fill(0x3b2a1c).stroke({ width: 1, color: 0x9c8a66 });
  g.roundRect(-11, -16, 22, 32, 3).fill(color);
  g.circle(0, 0, 7).fill(0xb3261e).stroke({ width: 1, color: 0x5a120e });
  return pk.add(g, 3);
}

export async function buildExpansionTextures(pk: Packer, theme: Theme): Promise<ExpansionTextures> {
  const tracks: TrackKey[] = ['commerce', 'council', 'academy'];
  const rec = <K extends string>(keys: readonly K[], f: (k: K) => Baked): Record<K, Baked> =>
    Object.fromEntries(keys.map((k) => [k, f(k)])) as Record<K, Baked>;
  const knights: Baked[][] = [];
  for (const [seat] of theme.players.entries()) {
    knights.push([1, 2, 3].map((l) => knight(pk, theme, seat, l)));
    await yieldTask();
  }
  return {
    knight: knights,
    glow: glow(pk, theme),
    rampart: rampart(pk, theme),
    capital: rec(tracks, (t) => capital(pk, theme, t)),
    caravan: caravan(pk, theme),
    disc: disc(pk),
    ship: ship(pk, theme),
    omen: rec(['sail', ...tracks] as OmenKey[], (f) => omenFace(pk, theme, f)),
    boonCard: rec(tracks, (t) => boonCard(pk, theme, t)),
    commodityCard: rec(['fabric', 'ingot', 'scroll'] as CommodityKey[], (k) =>
      commodityCard(pk, theme, k),
    ),
  };
}
