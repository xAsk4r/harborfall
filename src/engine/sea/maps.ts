/** The three Harborfall maps. Data only; validated by tests (see sea/validate). */
import { parseMap, type MapSource, type SeaMap } from './mapFormat';

/** A main island ringed by small outer islands. */
const GREAT_ISLE: MapSource = {
  id: 'great_isle',
  target: 12,
  rows: [
    '~    ~    ~    ~    ~    ~    ~    ~    ~    ~',
    '~    F5A  P9A  G4A  ~    ~    F3B  M8B  ~    ~',
    '~    H10A M6A  F11A P3A  ~    ~    O10B ~    ~',
    '~    P10A G5A  DA*  H9A  ~    ~    ~    ~    ~',
    '~    G12A F6A  M4A  G8A  ~    ~    H5C  G9C  ~',
    '~    H2A  P11A F9A  P4A  ~    ~    P11C ~    ~',
    '~    ~    ~    ~    ~    ~*   ~    ~    ~    ~',
    '~    M3D  G6D  ~    ~    F10E P5E  ~    ~    ~',
    '~    ~    O11D ~    ~    ~    M4E  ~    ~    ~',
    '~    ~    ~    ~    ~    ~    ~    ~    ~    ~',
  ],
  harbors: [
    [1, 1, 0, 'generic'],
    [1, 3, 0, 'wood'],
    [3, 4, 2, 'brick'],
    [5, 1, 2, 'generic'],
    [5, 3, 2, 'wool'],
    [2, 1, 3, 'grain'],
    [1, 6, 0, 'ore'],
    [4, 8, 0, 'generic'],
    [7, 5, 0, 'generic'],
  ],
  startIslands: ['A'],
};

/** An archipelago with no dominant island. */
const SCATTERED_KEYS: MapSource = {
  id: 'scattered_keys',
  target: 12,
  rows: [
    '~    ~    ~    ~    ~    ~    ~    ~    ~    ~    ~',
    '~    F5A  G9A  ~    P9B  M10B H10B ~    ~    ~    ~',
    '~    P8A  H9A  ~    ~    F6B  P11B ~    O5C  F4C  ~',
    '~    M5A  ~    ~    ~    ~    G3B  ~    G9C  ~    ~',
    '~    ~    ~    P3D  F9D  H8D* ~    ~    M6C  F10C   ~',
    '~    ~    ~    G6D  M4D  H10D ~    ~    ~    ~    ~',
    '~    H5E  G4E  ~    ~*   ~    ~    P8F  G10F ~    ~',
    '~    F10E P9E  ~    ~    ~    ~    H3F  F11F ~    ~',
    '~    G12E ~    ~    ~    ~    ~    M5F  ~    ~    ~',
    '~    ~    ~    ~    ~    ~    ~    ~    ~    ~    ~',
  ],
  harbors: [
    [1, 1, 0, 'generic'],
    [1, 5, 0, 'brick'],
    [2, 8, 0, 'ore'],
    [4, 3, 0, 'wool'],
    [5, 5, 2, 'generic'],
    [6, 1, 0, 'grain'],
    [6, 8, 1, 'generic'],
    [8, 7, 3, 'wood'],
    [2, 2, 2, 'generic'],
  ],
  startIslands: ['A', 'B', 'C', 'D', 'E', 'F'],
};

/** Two charted islands and an unexplored sea to the east. */
const FOG_REACH: MapSource = {
  id: 'fog_reach',
  target: 12,
  rows: [
    '~    ~    ~    ~    ~    ~    ~    ~    ~    ~    ~',
    '~    F5A  P9A  G4A  ~    ~    ?    ?    ?    ?    ~',
    '~    H10A M6A  F11A P3A  ~    ?    ?    ?    ?    ~',
    '~    P10A G5A  DA*  H8A  ~    ?    ?    ?    ?    ~',
    '~    G12A F6A  M4A  ~    ~    ?    ?    ?    ?    ~',
    '~    H2A  P11A ~    ~    ~*   ?    ?    ?    ?    ~',
    '~    ~    ~    ~    F9B  ~    ?    ?    ?    ?    ~',
    '~    M3C  ~    P10B G8B  ~    ~    ?    ?    ?    ~',
    '~    G6C  H4C  ~    F2B  ~    ~    ?    ?    ?    ~',
    '~    ~    ~    ~    ~    ~    ~    ~    ~    ~    ~',
  ],
  harbors: [
    [1, 1, 0, 'generic'],
    [1, 3, 0, 'wood'],
    [2, 1, 3, 'brick'],
    [3, 3, 2, 'generic'],
    [5, 1, 2, 'wool'],
    [5, 2, 1, 'grain'],
    [6, 4, 0, 'ore'],
    [7, 1, 1, 'generic'],
    [8, 4, 2, 'generic'],
  ],
  startIslands: ['A', 'B'],
  zone: 'Z',
  hiddenPool: {
    terrains: 'F F F P P P G G G H H M M O O ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~',
    tokens: [2, 3, 3, 4, 4, 5, 5, 9, 9, 10, 10, 11, 11, 12, 4],
  },
};

export const MAP_SOURCES: readonly MapSource[] = [GREAT_ISLE, SCATTERED_KEYS, FOG_REACH];

export const SEA_MAPS: Readonly<Record<string, SeaMap>> = Object.fromEntries(
  MAP_SOURCES.map((m) => [m.id, parseMap(m)]),
);
export const MAP_IDS: readonly string[] = MAP_SOURCES.map((m) => m.id);
