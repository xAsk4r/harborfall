import { fail, type StepResult } from '../core';
import type { Action, GameState } from '../types';
import { buildShip, chasePirate, movePirate, moveShip, pickGold, placeSetupShip } from './actions';

export * from './types';
export { MAP_IDS, MAP_SOURCES, SEA_MAPS } from './maps';
export { parseMap, type MapSource, type MapTile, type SeaMap } from './mapFormat';
export { validateMap, startVertices, MIN_START_SPOTS } from './validate';
export {
  boardMap,
  movableShips,
  shipDestinations,
  shipsLeft,
  pirateTargets,
  robberTargets,
} from './rules';

/** The module's actions. Returns undefined for every other action. */
export function dispatchSea(s: GameState, a: Action): StepResult | undefined {
  switch (a.type) {
    case 'place_setup_ship':
    case 'build_ship':
    case 'move_ship':
    case 'move_pirate':
    case 'chase_pirate':
    case 'pick_gold':
      break;
    default:
      return undefined;
  }
  if (s.sea === undefined) return fail('WRONG_PHASE', 'that action needs the seafaring module');
  switch (a.type) {
    case 'place_setup_ship':
      return placeSetupShip(s, a);
    case 'build_ship':
      return buildShip(s, a);
    case 'move_ship':
      return moveShip(s, a);
    case 'move_pirate':
      return movePirate(s, a);
    case 'chase_pirate':
      return chasePirate(s, a);
    case 'pick_gold':
      return pickGold(s, a);
  }
}
