// Freezes one real mid-game position (seeded bot game) for the prototypes, so both directions show
// the same facts. Run: npx tsx docs/design/tools/fixture.ts
import { writeFileSync } from 'node:fs';
import {
  TOPOLOGY,
  TRACK_COMMODITY,
  contributions,
  getLegalActions,
  improveCost,
  raiderStrength,
  victoryPoints,
  type GameState,
  type PlayerId,
  type Track,
} from '../../../src/engine';
import { newTable, setSeat } from '../../../src/ui/table/model';
import { createLayout } from '../../../src/render/layout';
import { giveBoons, mainAt } from '../../../e2e/xstage';

const TRACKS: readonly Track[] = ['commerce', 'council', 'academy'];
const L = createLayout(100, TOPOLOGY);
const base = mainAt(Number(process.argv[2] ?? 12), Number(process.argv[3] ?? 66)) as GameState;
if (!base) throw new Error('position not found');
const s = JSON.parse(
  JSON.stringify(giveBoons(base, ['canal_works', 'envoy', 'trade_winds'])),
) as GameState;
// a full hand shows the design under load; the counts are staged, the board is as played
const me = s.players[0] as unknown as { hand: Record<string, number> };
me.hand = { wood: 2, brick: 1, wool: 1, grain: 3, ore: 2 };
const x = s.exp as NonNullable<GameState['exp']>;
(x.boons as unknown as string[][])[0] = ['canal_works', 'envoy', 'trade_winds'];
(x.commodities as unknown as Record<string, number>[])[0] = { fabric: 3, ingot: 1, scroll: 1 };

const round = (n: number) => Math.round(n * 10) / 10;
const pt = (p: { x: number; y: number }) => ({ x: round(p.x), y: round(p.y) });
const out = {
  hexes: s.board.hexes.map((h, i) => ({
    ...pt(L.hex(i)),
    terrain: h.terrain,
    token: h.token ?? 0,
  })),
  harbors: s.board.harbors.map((h) => {
    const e = L.edge(h.edge);
    return { ...pt(e), a: pt(e.a), b: pt(e.b), type: h.type };
  }),
  robber: pt(L.hex(s.robber)),
  roads: s.edges.flatMap((o, e) =>
    o === null ? [] : [{ a: pt(L.edge(e).a), b: pt(L.edge(e).b), seat: o }],
  ),
  buildings: s.vertices.flatMap((b, v) =>
    b === null
      ? []
      : [
          {
            ...pt(L.vertex(v)),
            kind: b.kind,
            seat: b.owner,
            wall: x.ramparts?.includes?.(v) ?? false,
            capital: TRACKS.find((k) => x.metropolis[k] === v) ?? null,
          },
        ],
  ),
  knights: x.knights.map((k) => ({
    ...pt(L.vertex(k.vertex)),
    seat: k.owner,
    level: k.level,
    active: k.active,
  })),
  turn: s.turnNumber,
  dice: s.lastRoll,
  raiders: x.raiders,
  strength: raiderStrength(s),
  defense: contributions(s).reduce((a, b) => a + b, 0),
  players: s.players.map((p, i) => ({
    vp: victoryPoints(s, i as PlayerId),
    cards:
      Object.values(p.hand).reduce((a, b) => a + b, 0) +
      Object.values(x.commodities[i] ?? {}).reduce((a, b) => a + b, 0),
    boons: x.boons[i]?.length ?? 0,
    strength: x.knights.filter((k) => k.owner === i && k.active).reduce((a, k) => a + k.level, 0),
    levels: TRACKS.map((k) => x.improvements[i]?.[k] ?? 0),
    longest: s.awards.longestRoad === i,
  })),
  hand: me.hand,
  commodities: x.commodities[0],
  boons: x.boons[0],
  tracks: TRACKS.map((k) => {
    const level = x.improvements[0]?.[k] ?? 0;
    const v = x.metropolis[k];
    return {
      track: k,
      level,
      cost: level >= 5 ? 0 : improveCost(s, 0, k),
      commodity: TRACK_COMMODITY[k],
      owner: v === null || v === undefined ? null : (s.vertices[v]?.owner ?? null),
    };
  }),
  legal: [...new Set(getLegalActions(s, 0).map((a) => a.type))],
};
let seed = 11;
const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// the same table facts for both directions: a sail was just rolled, the raiders are two steps away
const names = ['سعد', 'نورة', 'فهد', 'ريم'];
const table = setSeat(newTable(names, 'expansion', rng), 0, {
  vp: 6,
  levels: { commerce: 3, council: 1, academy: 2 },
  boons: ['canal_works', 'envoy', 'trade_winds'],
});
const seats = table.seats.map((seat, i) => ({ ...seat, last: [8, 5, 11, 6][i] }));
writeFileSync(
  'docs/design/prototypes/fixture.json',
  JSON.stringify({
    game: out,
    table: {
      board: table.board,
      seats: seats.map(({ name, last, vp, levels, boons }) => ({ name, last, vp, levels, boons })),
      current: 0,
      dice: { a: 2, b: 6, event: 'sail' },
      raiders: 5,
    },
  }),
);
console.log(
  JSON.stringify(
    { ...out, hexes: out.hexes.length, roads: out.roads.length, harbors: out.harbors.slice(0, 2) },
    null,
    1,
  ),
);
