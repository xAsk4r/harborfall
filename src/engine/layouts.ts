/**
 * Hex layouts by map id. The base game has no id (its layout is `buildHexList`); maps with their own
 * layout register here. Pure data: imports nothing from topology or state.
 */
import type { Axial } from './hex';
import { SEA_MAPS } from './sea/maps';
import { TABLE_LAYOUTS } from './table/maps';

export const LAYOUTS: Readonly<Record<string, readonly Axial[]>> = {
  ...Object.fromEntries(Object.values(SEA_MAPS).map((m) => [m.id, m.hexes])),
  ...TABLE_LAYOUTS,
};
