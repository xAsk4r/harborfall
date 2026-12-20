import { describe, expect, it } from 'vitest';
import { TOPOLOGY, longestRoadLength, type GameState } from '../../src/engine';
import { build, chain, give, mainState, must, road, roads, withDev } from './helpers';

const len = (s: GameState, p: 0 | 1 | 2 | 3 = 0) => longestRoadLength(s, p);
/** Runs a build_road through the reducer so the award logic fires. */
const extend = (s: GameState, p: 0 | 1 | 2 | 3, edge: number) =>
  must(
    { ...give(s, p, { wood: 1, brick: 1 }), current: p },
    { type: 'build_road', player: p, edge },
  ).state;

describe('longest road', () => {
  it('straight chain: 4 roads is not enough, 5 takes the award', () => {
    const c = chain(0, 5);
    let s = build(mainState(), c.vs[0] as number, 0);
    s = roads(s, 0, c.es.slice(0, 3));
    s = extend(s, 0, c.es[3] as number);
    expect(len(s)).toBe(4);
    expect(s.awards.longestRoad).toBeNull();
    s = extend(s, 0, c.es[4] as number);
    expect(len(s)).toBe(5);
    expect(s.awards.longestRoad).toBe(0);
  });

  it('branch: longest trail ignores the spur (6 roads, length 5)', () => {
    const c = chain(0, 5);
    const mid = c.vs[2] as number;
    const spur = (TOPOLOGY.vertexEdges[mid] as readonly number[]).find(
      (e) => !c.es.includes(e),
    ) as number;
    const s = roads(mainState(), 0, [...c.es, spur]);
    expect(len(s)).toBe(5);
  });

  it('loop: a closed ring of 6 counts all 6; ring plus a tail counts 7', () => {
    const hexV = [...(TOPOLOGY.hexVertices[9] as readonly number[])];
    const ring = hexV.map((v, i) => {
      const w = hexV[(i + 1) % 6] as number;
      return TOPOLOGY.edgeVertices.findIndex(
        ([a, b]) => (a === v && b === w) || (a === w && b === v),
      );
    });
    let s = roads(mainState(), 0, ring);
    expect(len(s)).toBe(6);
    const tail = (TOPOLOGY.vertexEdges[hexV[0] as number] as readonly number[]).find(
      (e) => !ring.includes(e),
    ) as number;
    s = road(s, 0, tail);
    expect(len(s)).toBe(7);
  });

  it('is broken by an opponent settlement in the middle', () => {
    const c = chain(0, 6);
    let s = roads(mainState(), 0, c.es);
    expect(len(s)).toBe(6);
    s = build(s, c.vs[3] as number, 1);
    expect(len(s)).toBe(3);
    // an opponent building at the END of the chain does not shorten it
    expect(len(build(roads(mainState(), 0, c.es), c.vs[6] as number, 1))).toBe(6);
  });

  it('tie keeps the current holder; strictly longer takes it', () => {
    const a = chain(0, 6);
    const b = chain(53, 6, a.vs);
    let s = roads(mainState(), 0, a.es.slice(0, 5));
    s = { ...s, awards: { ...s.awards, longestRoad: 0 } };
    s = roads(s, 1, b.es.slice(0, 4));
    s = extend(s, 1, b.es[4] as number); // player 1 ties at 5
    expect(s.awards.longestRoad).toBe(0);
    s = extend(s, 1, b.es[5] as number); // 6 > 5
    expect(s.awards.longestRoad).toBe(1);
  });

  it('holder cut below 5 loses the award; nobody holds it when nobody has 5', () => {
    const c = chain(0, 5);
    const side = (TOPOLOGY.vertexEdges[c.vs[2] as number] as readonly number[]).find(
      (e) => !c.es.includes(e),
    ) as number;
    let s = roads(mainState(), 0, c.es);
    s = { ...s, awards: { ...s.awards, longestRoad: 0 } };
    s = build(s, c.vs[2] as number, 1);
    s = extend(s, 1, side); // any build by anyone recomputes the award
    expect(s.awards.longestRoad).toBeNull();
  });

  it('holder cut below 5 passes the award to a unique challenger with 5+', () => {
    const a = chain(0, 5);
    const b = chain(53, 5, a.vs);
    let s = roads(mainState(), 0, a.es);
    s = roads(s, 1, b.es);
    s = { ...s, awards: { ...s.awards, longestRoad: 0 } };
    s = build(s, a.vs[2] as number, 1); // cuts player 0 in two
    s = extend(
      s,
      1,
      (TOPOLOGY.vertexEdges[b.vs[0] as number] as readonly number[]).find(
        (e) => s.edges[e] === null,
      ) as number,
    );
    expect(s.awards.longestRoad).toBe(1);
  });

  it('two challengers tied at the top with no holder: nobody gets it', () => {
    const a = chain(0, 5);
    const b = chain(53, 5, a.vs);
    let s = roads(mainState(), 0, a.es.slice(0, 4));
    s = roads(s, 1, b.es.slice(0, 4));
    s = extend(s, 0, a.es[4] as number);
    expect(s.awards.longestRoad).toBe(0); // first to reach 5 holds it
    s = { ...s, awards: { ...s.awards, longestRoad: null } };
    s = extend(s, 1, b.es[4] as number);
    expect(s.awards.longestRoad).toBeNull(); // 5 vs 5, no holder -> nobody
  });

  it('a settlement that cuts the road triggers the recompute (build_settlement)', () => {
    const c = chain(0, 5);
    const side = (TOPOLOGY.vertexEdges[c.vs[2] as number] as readonly number[]).find(
      (e) => !c.es.includes(e),
    ) as number;
    let s = roads(mainState(1, 1), 0, c.es);
    s = { ...s, awards: { ...s.awards, longestRoad: 0 } };
    s = road(s, 1, side);
    s = give(s, 1, { wood: 1, brick: 1, wool: 1, grain: 1 });
    s = must(s, { type: 'build_settlement', player: 1, vertex: c.vs[2] as number }).state;
    expect(s.awards.longestRoad).toBeNull();
  });
});

describe('largest army', () => {
  const knight = (s: GameState, p: 0 | 1 | 2 | 3, played: number) => {
    let x = withDev({ ...s, current: p, phase: 'main', devPlayed: false }, p, ['knight']);
    x = {
      ...x,
      players: x.players.map((pl, i) => (i === p ? { ...pl, knightsPlayed: played } : pl)),
    };
    return must(x, { type: 'play_knight', player: p }).state;
  };

  it('needs 3 knights; ties keep the holder; strictly more takes it', () => {
    const s0 = mainState();
    const two = knight(s0, 0, 1);
    expect(two.awards.largestArmy).toBeNull();
    const three = knight(s0, 0, 2);
    expect(three.awards.largestArmy).toBe(0);
    const tie = knight({ ...three, phase: 'main' }, 1, 2);
    expect(tie.awards.largestArmy).toBe(0);
    const four = knight({ ...three, phase: 'main' }, 1, 3);
    expect(four.awards.largestArmy).toBe(1);
  });
});
