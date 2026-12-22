// id, sheet, box [x,y,w,h], kind, decision, note
const C = ['red', 'blue', 'yellow', 'green'],
  out = [];
const add = (id, sheet, box, kind, dec, note = '') => out.push({ id, sheet, box, kind, dec, note });
const L = 'pieces-land',
  P = 'pieces-sea';
const row = (name, sheet, boxes, dec, note) =>
  boxes.forEach((b, i) => add(`${name}.${C[i]}`, sheet, b, 'cut', dec, note));
row(
  'settlement',
  L,
  [
    [111, 63, 131, 128],
    [334, 63, 131, 129],
    [556, 63, 133, 129],
    [779, 63, 132, 129],
  ],
  'use',
);
row(
  'city',
  L,
  [
    [83, 214, 189, 164],
    [306, 213, 189, 164],
    [530, 214, 189, 163],
    [753, 214, 189, 163],
  ],
  'use',
);
row(
  'knight1',
  L,
  [
    [134, 398, 80, 101],
    [357, 399, 81, 101],
    [580, 398, 81, 102],
    [803, 399, 81, 100],
  ],
  'use',
);
row(
  'knight2',
  L,
  [
    [130, 515, 101, 102],
    [354, 516, 100, 101],
    [576, 515, 101, 103],
    [800, 516, 100, 101],
  ],
  'use',
);
row(
  'knight3',
  L,
  [
    [101, 625, 127, 122],
    [324, 625, 127, 122],
    [547, 625, 129, 123],
    [770, 625, 127, 122],
  ],
  'use',
);
add('robber', L, [348, 767, 107, 120], 'cut', 'use');
add('merchant', L, [488, 791, 112, 92], 'cut', 'use');
add('sack', L, [619, 804, 62, 74], 'cut', 'spare');
row(
  'beam',
  L,
  [
    [84, 904, 87, 59],
    [185, 904, 86, 59],
    [529, 904, 86, 59],
    [752, 904, 85, 59],
  ],
  'color ref',
  'roads are drawn in code from its colors and grain',
);
add('beam.blue-dup', L, [306, 904, 86, 59], 'cut', 'unused', 'duplicate');
[
  ['brown', [408, 905, 86, 59]],
  ['yellow', [630, 904, 88, 60]],
  ['green', [853, 906, 87, 58]],
].forEach(([n, b]) =>
  add(`bridge.${n}`, L, b, 'cut', 'unused', 'the brief excludes bridges; no red one exists'),
);
row(
  'ship',
  P,
  [
    [87, 79, 185, 169],
    [311, 78, 185, 170],
    [535, 78, 185, 170],
    [760, 78, 185, 170],
  ],
  'use (Phase 13)',
);
add('pirate', P, [295, 662, 208, 186], 'cut', 'use (Phase 13)');
row(
  'large-ship',
  P,
  [
    [61, 289, 218, 181],
    [287, 289, 217, 181],
    [513, 289, 218, 182],
    [739, 289, 218, 181],
  ],
  'spare',
);
row(
  'dock',
  P,
  [
    [80, 509, 186, 139],
    [306, 509, 186, 139],
    [532, 508, 186, 140],
    [758, 509, 185, 139],
  ],
  'spare',
);
add('barge', P, [550, 721, 190, 116], 'cut', 'spare');
[
  ['anchor', [113, 881, 62, 76], [534, 881, 62, 76]],
  ['compass-rose', [201, 875, 85, 86], [622, 875, 85, 86]],
  ['compass', [310, 893, 72, 54], [730, 892, 73, 56]],
  ['crates', [409, 879, 82, 76], [831, 879, 81, 76]],
].forEach(([n, a, b]) => {
  add(`icon.${n}`, P, a, 'cut', 'use', 'UI decoration');
  add(`icon.${n}-dup`, P, b, 'cut', 'unused', 'duplicate');
});
[
  ['forest', [51, 171, 275, 313]],
  ['fields', [374, 171, 276, 314]],
  ['pasture', [698, 171, 275, 314]],
  ['hills', [51, 540, 275, 314]],
  ['mountains', [374, 540, 276, 314]],
  ['desert', [698, 540, 275, 314]],
].forEach(([n, b]) => add(`tile.${n}`, 'tiles-land', b, 'land', 'use'));
[
  ['jungle-island', [24, 51, 315, 275], 0],
  ['coral-islets', [355, 51, 314, 275], 0],
  ['harbor', [685, 51, 315, 275], 0],
  ['galleon', [24, 374, 315, 276], 0],
  ['shipwreck', [355, 374, 314, 276], 'd'],
  ['serpent', [685, 374, 315, 276], 'd'],
  ['lighthouse', [24, 698, 315, 276], 'd'],
  ['village-island', [355, 698, 314, 276], 0],
  ['fog', [685, 698, 315, 276], 'f'],
].forEach(([n, b, k]) =>
  add(
    `tile.${n}`,
    'tiles-sea',
    b,
    'sea',
    k === 0 ? 'not on board' : 'use (Phase 13)',
    k === 0
      ? n === 'galleon'
        ? 'looks like a player ship'
        : 'looks like buildable land'
      : k === 'd'
        ? 'rare decoration'
        : 'unexplored hex',
  ),
);
const T = {
  commerce: [
    [125, 58, 227, 131],
    [116, 196, 243, 121],
    [112, 324, 252, 122],
    [112, 452, 252, 122],
    [112, 582, 252, 122],
  ],
  council: [
    [556, 57, 231, 132],
    [550, 195, 245, 122],
    [547, 323, 250, 123],
    [547, 451, 250, 123],
    [546, 580, 252, 123],
  ],
  academy: [
    [992, 58, 226, 131],
    [986, 196, 242, 121],
    [982, 324, 249, 122],
    [980, 452, 251, 122],
    [979, 582, 252, 122],
  ],
};
for (const [k, v] of Object.entries(T))
  v.forEach((b, i) =>
    add(
      `improve.${k}.${5 - i}`,
      'ui-improvements',
      b,
      'rect',
      'use',
      'level ' + (5 - i) + '; painted side icons left out',
    ),
  );
add(
  'raider-track.scene',
  'ui-barbarian-track',
  [0, 0, 1344, 756],
  'rect',
  'use',
  'full image, so the frame corners stay whole; longship painted out behind the sprite',
);
add(
  'raider-track.longship',
  'ui-barbarian-track',
  [66, 414, 150, 136],
  'rect',
  'use',
  'hand mask needed: the box overlaps disc 1',
);
add(
  'panel.frame',
  'ui-sea-panel',
  [0, 0, 864, 1152],
  'rect',
  'use',
  'sliced into a scalable frame',
);
add('panel.card-explore', 'ui-sea-panel', [120, 460, 291, 401], 'rect', 'use');
add('panel.card-trade', 'ui-sea-panel', [455, 460, 291, 401], 'rect', 'use');
add('panel.ship-row', 'ui-sea-panel', [50, 120, 764, 255], 'rect', 'unused', 'per the brief');
add('panel.node-track', 'ui-sea-panel', [60, 925, 744, 180], 'rect', 'unused', 'per the brief');
add('ref.sea-map', 'ref-sea-map', [0, 0, 1152, 864], 'rect', 'reference');
add(
  'ref.base-board',
  'ref-base-board',
  [0, 0, 1024, 1024],
  'rect',
  'reference',
  'terrain counts differ from the game',
);
export const crops = out;
export const files = {
  'pieces-land': ['pieces-buildings-knights-roads', 1024, 1024],
  'tiles-sea': ['tiles-sea', 1024, 1024],
  'pieces-sea': ['pieces-ships', 1024, 1024],
  'ref-sea-map': ['board-islands', 1152, 864],
  'ui-sea-panel': ['sea-tracks-and-cards', 864, 1152],
  'ui-improvements': ['improvement-tracks', 1344, 756],
  'ui-barbarian-track': ['raider-track', 1344, 756],
  'ref-base-board': ['board-base-island', 1024, 1024],
  'tiles-land': ['tiles-terrain', 1024, 1024],
};
