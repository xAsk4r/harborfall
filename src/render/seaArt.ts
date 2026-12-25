import { Graphics } from 'pixi.js';
import { loadIcon } from './art';
import { patternRect, type Baked, type Packer } from './textures';
import { GAME_SEATS, type Theme } from './theme';

export interface SeaTextures {
  /** Per seat. */
  ship: Baked[];
  pirate: Baked;
  /** Rare painted sea hexes; empty when the file did not load (plain sea stays). */
  decorations: Baked[];
  /** Medallion on islands that pay the island bonus. */
  marker: Baked;
}

const OUTLINE = { width: 1.4, color: 0x1a120c, alpha: 0.85 };

interface ShipLook {
  readonly hull: number;
  readonly hullDark: number;
  readonly sail: number;
  readonly pattern: Theme['players'][number]['pattern'];
  readonly ink: number;
}

/** A small two-sail ship seen from the side; the origin is its waterline. */
function hull(theme: Theme, c: ShipLook): Graphics {
  const g = new Graphics();
  g.ellipse(4, 1, 30, 7).fill({ color: theme.shadow.color, alpha: 0.3 });
  g.moveTo(-28, -14)
    .lineTo(26, -14)
    .quadraticCurveTo(24, 1, 12, 1)
    .lineTo(-18, 1)
    .quadraticCurveTo(-27, 0, -28, -14)
    .fill(c.hull)
    .stroke(OUTLINE);
  g.moveTo(-26, -6).lineTo(23, -6).stroke({ width: 1.6, color: c.hullDark });
  for (const x of [-10, 14])
    g.moveTo(x, -14).lineTo(x, -56).stroke({ width: 2.4, color: 0x3e2414 });
  g.rect(-22, -50, 22, 30).fill(c.sail).stroke(OUTLINE);
  patternRect(g, c.pattern, -20, -48, -2, -22, c.ink);
  g.poly([16, -52, 16, -20, 32, -20]).fill(c.sail).stroke(OUTLINE);
  g.poly([-10, -64, 2, -60, -10, -56]).fill(c.sail).stroke({ width: 1, color: 0x1a120c });
  return g;
}

/** A gold-ringed island: the shape of the painted marker without its detail. */
function marker(): Graphics {
  const g = new Graphics();
  g.circle(0, 0, 22).fill(0xfbf3dc).stroke({ width: 2.4, color: 0x2b2118 });
  g.circle(0, 0, 18).fill(0x5aa6c4).stroke({ width: 1.8, color: 0xb9862b });
  g.ellipse(0, 9, 14, 6).fill(0xe8d29a).stroke({ width: 1.4, color: 0x2b2118 });
  g.moveTo(0, 5).lineTo(1, -8).stroke({ width: 2.6, color: 0x6b4a2a });
  g.circle(1, -9, 6).fill(0x3f7a3a);
  return g;
}

export async function buildSeaTextures(
  pk: Packer,
  theme: Theme,
  files: Record<string, Baked> | null,
): Promise<SeaTextures> {
  const icon = await loadIcon('marker-island', 3);
  return {
    ship: theme.players.slice(0, GAME_SEATS).map(
      (p, i) =>
        files?.[`ship.${i}`] ??
        pk.add(
          hull(theme, {
            hull: 0x8a5a36,
            hullDark: 0x5a3a22,
            sail: p.color,
            pattern: p.pattern,
            ink: p.pattern === 'plain' ? p.dark : 0xffffff,
          }),
          3,
          1.15,
        ),
    ),
    pirate:
      files?.['pirate'] ??
      pk.add(
        hull(theme, {
          hull: 0x3a332f,
          hullDark: 0x1a120c,
          sail: 0x2e2a2a,
          pattern: 'plain',
          ink: 0xffffff,
        }),
        3,
        1.35,
      ),
    decorations: ['sea.shipwreck', 'sea.serpent', 'sea.lighthouse'].flatMap((id) => {
      const f = files?.[id];
      return f ? [f] : [];
    }),
    marker: icon ? { texture: icon, anchor: { x: 0.5, y: 0.5 }, scale: 1 } : pk.add(marker(), 3),
  };
}
