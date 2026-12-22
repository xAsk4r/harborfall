/**
 * The map format (SPEC 15.5). A map is written as rows of cells and parsed into plain data.
 * Pure data code: imports nothing from topology or state.
 */
import type { Axial } from '../hex';
import type { HarborType, Terrain } from '../types';

export interface MapSource {
  readonly id: string;
  /** Points to win without expansion mode. */
  readonly target: number;
  /**
   * Pointy-top rows, odd rows shifted half a hex to the right. Cells: `~` sea, `~*` sea with the
   * pirate, `?` hidden, `-` no hex, or land `<terrain><token?><island>` with `*` for the robber.
   * Terrains: F forest, P pasture, G fields, H hills, M mountains, D desert, O gold.
   */
  readonly rows: readonly string[];
  /** `[row, column, side, type]`; side 0..5 = NE, E, SE, SW, W, NW of a land hex. */
  readonly harbors: readonly (readonly [number, number, number, HarborType])[];
  /** Islands whose coasts and inland may take setup settlements. */
  readonly startIslands: readonly string[];
  /** Island id shared by every hidden hex. */
  readonly zone?: string;
  /** Contents shuffled over the hidden hexes by the game seed. */
  readonly hiddenPool?: { readonly terrains: string; readonly tokens: readonly number[] };
}

export interface MapTile {
  readonly terrain: Terrain;
  readonly token: number | null;
  readonly island: string | null;
}

export interface SeaMap {
  readonly id: string;
  readonly target: number;
  readonly hexes: readonly Axial[];
  /** Hidden hexes read as `unknown` here; the pool holds what they may be. */
  readonly tiles: readonly MapTile[];
  readonly harbors: readonly {
    readonly hex: number;
    readonly side: number;
    readonly type: HarborType;
  }[];
  readonly startIslands: readonly string[];
  readonly robber: number;
  readonly pirate: number;
  readonly hidden: readonly number[];
  readonly hiddenPool: {
    readonly terrains: readonly Terrain[];
    readonly tokens: readonly number[];
  };
}

const TERRAIN_LETTERS: Readonly<Record<string, Terrain>> = {
  F: 'forest',
  P: 'pasture',
  G: 'fields',
  H: 'hills',
  M: 'mountains',
  D: 'desert',
  O: 'gold',
  '~': 'sea',
};

const terrainOf = (letter: string): Terrain => {
  const t = TERRAIN_LETTERS[letter];
  if (t === undefined) throw new Error(`unknown terrain ${letter}`);
  return t;
};

export function parseMap(src: MapSource): SeaMap {
  const hexes: Axial[] = [];
  const tiles: MapTile[] = [];
  const hidden: number[] = [];
  const at = new Map<string, number>();
  let robber = -1;
  let pirate = -1;

  src.rows.forEach((row, r) => {
    row
      .trim()
      .split(/\s+/)
      .forEach((cell, c) => {
        if (cell === '-') return;
        const h = hexes.length;
        at.set(`${r},${c}`, h);
        hexes.push({ q: c - Math.floor(r / 2), r });
        if (cell === '?') {
          hidden.push(h);
          tiles.push({ terrain: 'unknown', token: null, island: src.zone ?? null });
          return;
        }
        const m = /^([FPGHMDO~])(\d*)([A-Z]?)(\*?)$/.exec(cell);
        if (m === null) throw new Error(`bad cell ${cell} in ${src.id}`);
        const [, letter, token, island, star] = m as unknown as string[];
        const terrain = terrainOf(letter as string);
        if (star !== '') {
          if (terrain === 'sea') pirate = h;
          else robber = h;
        }
        tiles.push({
          terrain,
          token: token === '' ? null : Number(token),
          island: island === '' ? null : (island as string),
        });
      });
  });

  return {
    id: src.id,
    target: src.target,
    hexes,
    tiles,
    harbors: src.harbors.map(([r, c, side, type]) => ({
      hex: at.get(`${r},${c}`) ?? -1,
      side,
      type,
    })),
    startIslands: src.startIslands,
    robber,
    pirate,
    hidden,
    hiddenPool: {
      terrains: (src.hiddenPool?.terrains ?? '')
        .split(/\s+/)
        .filter((x) => x !== '')
        .map(terrainOf),
      tokens: src.hiddenPool?.tokens ?? [],
    },
  };
}
