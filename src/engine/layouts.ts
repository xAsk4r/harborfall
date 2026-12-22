/**
 * Hex layouts by map id. The base game has no id (its layout is `buildHexList`); maps with their own
 * layout register here. Pure data: imports nothing from topology or state.
 */
import type { Axial } from './hex';

export const LAYOUTS: Readonly<Record<string, readonly Axial[]>> = {};
