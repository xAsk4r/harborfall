/** The island on the menu, a real game played by the bots and stopped near its end. */
import type { IslandHarbor, IslandHex, IslandPieces } from './island';

const HEXES = [
  [300, -173.2, 'fields', 11],
  [300, 0, 'pasture', 6],
  [300, 173.2, 'mountains', 12],
  [150, -259.8, 'fields', 6],
  [150, -86.6, 'desert', 0],
  [150, 86.6, 'forest', 10],
  [150, 259.8, 'hills', 5],
  [0, -346.4, 'hills', 3],
  [0, -173.2, 'hills', 4],
  [0, 0, 'fields', 10],
  [0, 173.2, 'pasture', 8],
  [0, 346.4, 'pasture', 11],
  [-150, -259.8, 'mountains', 8],
  [-150, -86.6, 'forest', 2],
  [-150, 86.6, 'forest', 5],
  [-150, 259.8, 'mountains', 4],
  [-300, -173.2, 'fields', 3],
  [-300, 0, 'forest', 9],
  [-300, 173.2, 'pasture', 9],
] as const;
const HARBORS = [
  [400, 173.2, 350, 86.6, 'wood'],
  [400, -173.2, 350, -86.6, 'generic'],
  [250, -259.8, 200, -346.4, 'generic'],
  [-50, -433, -100, -346.4, 'grain'],
  [-250, -259.8, -350, -259.8, 'brick'],
  [-350, -86.6, -400, 0, 'generic'],
  [-250, 259.8, -350, 259.8, 'generic'],
  [-50, 433, -100, 346.4, 'wool'],
  [200, 346.4, 100, 346.4, 'ore'],
] as const;
const ROADS = [
  [350, -86.6, 250, -86.6, 3],
  [250, -86.6, 200, 0, 3],
  [250, 86.6, 200, 0, 3],
  [200, 0, 100, 0, 3],
  [200, 173.2, 100, 173.2, 3],
  [100, -346.4, 50, -259.8, 1],
  [100, -173.2, 50, -86.6, 0],
  [50, -259.8, -50, -259.8, 1],
  [50, -86.6, -50, -86.6, 0],
  [-50, -259.8, -100, -173.2, 1],
  [-50, 86.6, -100, 173.2, 0],
  [-100, -173.2, -200, -173.2, 2],
  [-200, 0, -250, 86.6, 2],
  [-200, 173.2, -250, 86.6, 2],
  [-200, 173.2, -250, 259.8, 2],
  [-350, -259.8, -400, -173.2, 1],
  [-350, -86.6, -400, -173.2, 1],
] as const;
const BUILDINGS = [
  [350, -86.6, 'settlement', 3],
  [250, 86.6, 'city', 3],
  [100, 0, 'settlement', 3],
  [100, 173.2, 'city', 3],
  [-50, -259.8, 'city', 1],
  [-50, -86.6, 'city', 0],
  [-100, 173.2, 'city', 0],
  [-200, -173.2, 'city', 2],
  [-250, 86.6, 'city', 2],
  [-250, 259.8, 'settlement', 2],
  [-350, -86.6, 'city', 1],
] as const;
const KNIGHTS = [
  [-100, -173.2, 2, 2, true],
  [200, 0, 3, 2, true],
  [50, -86.6, 0, 2, true],
  [-50, 86.6, 0, 2, true],
  [-200, 0, 2, 1, true],
  [-350, -259.8, 1, 2, true],
  [200, 173.2, 3, 2, true],
  [250, -86.6, 3, 1, true],
  [50, -259.8, 1, 1, true],
] as const;

export const MENU_ISLAND: { hexes: readonly IslandHex[]; harbors: readonly IslandHarbor[] } = {
  hexes: HEXES.map(([x, y, terrain, token]) => ({ x, y, terrain, token })),
  harbors: HARBORS.map(([ax, ay, bx, by, type]) => ({
    x: (ax + bx) / 2,
    y: (ay + by) / 2,
    a: { x: ax, y: ay },
    b: { x: bx, y: by },
    type,
  })),
};
export const MENU_PIECES: IslandPieces = {
  roads: ROADS.map(([ax, ay, bx, by, seat]) => ({
    a: { x: ax, y: ay },
    b: { x: bx, y: by },
    seat,
  })),
  buildings: BUILDINGS.map(([x, y, kind, seat]) => ({ x, y, kind, seat })),
  knights: KNIGHTS.map(([x, y, seat, level, active]) => ({ x, y, seat, level, active })),
  robber: { x: 0, y: 173.2 },
};
