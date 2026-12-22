import { at } from './at';
import { COST, canPay } from '../core';
import { topologyFor } from '../topology';
import { RESOURCES, type Action, type GameState, type PlayerId } from '../types';
import { S, checkShip, movableShips, pirateTargets, shipDestinations, shipSpot } from './rules';

/** Module actions on top of the shared legal list. */
export function seaLegal(s: GameState, p: PlayerId, base: Action[]): Action[] {
  if (s.phase === 'gold') {
    return S(s).gold[0] !== p
      ? []
      : RESOURCES.filter((r) => s.bank[r] > 0).map((resource) => ({
          type: 'pick_gold' as const,
          player: p,
          resource,
        }));
  }
  if (p !== s.current) return base;
  const ships = (): Action[] =>
    S(s).ships.flatMap((_, edge) =>
      checkShip(s, p, edge) === null ? [{ type: 'build_ship' as const, player: p, edge }] : [],
    );
  switch (s.phase) {
    case 'setup_forward':
    case 'setup_backward': {
      const from = s.setup.pendingRoadFrom;
      if (from === null) return base;
      return [
        ...base,
        ...at(topologyFor(s.board).vertexEdges, from).flatMap((edge) =>
          shipSpot(s, p, edge) === null
            ? [{ type: 'place_setup_ship' as const, player: p, edge }]
            : [],
        ),
      ];
    }
    case 'road_building':
      return S(s).roadsOnly ? base : [...base, ...ships()];
    case 'move_robber':
      return [
        ...base,
        ...pirateTargets(s).map((hex) => ({ type: 'move_pirate' as const, player: p, hex })),
      ];
    case 'main': {
      const out = [...base];
      if (canPay(at(s.players, p).hand, COST.ship)) out.push(...ships());
      for (const from of movableShips(s, p))
        for (const to of shipDestinations(s, p, from))
          out.push({ type: 'move_ship', player: p, from, to });
      return out;
    }
    default:
      return base;
  }
}
