import { describe, expect, it } from 'vitest';
import {
  applyAction,
  createGame,
  getLegalActions,
  type Action,
  type GameState,
} from '../../src/engine';
import { pickableActions, toTargets } from '../../src/render/targets';

const apply = (s: GameState, a: Action): GameState => {
  const r = applyAction(s, a);
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return r.state;
};

describe('pickableActions', () => {
  it('highlights exactly the legal setup vertices, and each maps to its action', () => {
    const s = createGame({ seed: 3 });
    const legal = getLegalActions(s, s.current);
    const m = pickableActions(legal, null);
    const placements = legal.filter((a) => a.type === 'place_setup_settlement');
    expect(m.size).toBe(placements.length);
    expect([...toTargets(m).vertices].sort((a, b) => a - b)).toEqual(
      placements
        .map((a) => (a.type === 'place_setup_settlement' ? a.vertex : -1))
        .sort((a, b) => a - b),
    );
    for (const [a] of m.values()) expect(applyAction(s, a as Action).ok).toBe(true);
  });

  it('then highlights only legal setup roads', () => {
    let s = createGame({ seed: 3 });
    const first = getLegalActions(s, s.current)[0] as Action;
    s = apply(s, first);
    const legal = getLegalActions(s, s.current);
    const t = toTargets(pickableActions(legal, null));
    expect(t.vertices).toEqual([]);
    expect(t.edges.length).toBe(legal.filter((a) => a.type === 'place_setup_road').length);
    expect(t.edges.length).toBeGreaterThan(0);
  });

  it('shows build actions only in the matching mode', () => {
    const legal: Action[] = [
      { type: 'build_road', player: 0, edge: 5 },
      { type: 'build_settlement', player: 0, vertex: 7 },
      { type: 'build_city', player: 0, vertex: 9 },
      { type: 'end_turn', player: 0 },
    ];
    expect(pickableActions(legal, null).size).toBe(0);
    expect([...pickableActions(legal, 'road').keys()]).toEqual(['edge:5']);
    expect([...pickableActions(legal, 'settlement').keys()]).toEqual(['vertex:7']);
    expect([...pickableActions(legal, 'city').keys()]).toEqual(['vertex:9']);
  });

  it('keeps both actions of an edge that takes a road or a ship', () => {
    const road: Action = { type: 'place_setup_road', player: 0, edge: 5 };
    const ship: Action = { type: 'place_setup_ship', player: 0, edge: 5 };
    expect(pickableActions([road, ship], null).get('edge:5')).toEqual([road, ship]);
  });

  it('separates road and ship modes, and shows both while a free route piece is placed', () => {
    const road: Action = { type: 'build_road', player: 0, edge: 5 };
    const ship: Action = { type: 'build_ship', player: 0, edge: 5 };
    const far: Action = { type: 'build_ship', player: 0, edge: 8 };
    const legal = [road, ship, far];
    expect(pickableActions(legal, null).size).toBe(0);
    expect([...pickableActions(legal, 'road').values()]).toEqual([[road]]);
    expect([...pickableActions(legal, 'ship').values()]).toEqual([[ship], [far]]);
    expect([...pickableActions(legal, 'route').values()]).toEqual([[road, ship], [far]]);
  });
});
