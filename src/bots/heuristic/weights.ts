import type { Resource } from '../../engine';

/** Every tunable number of HeuristicBot. A difficulty level is just another Weights object. */
export interface Weights {
  /** Base value of one pip of each resource. */
  resource: Record<Resource, number>;
  /** Exponent applied to board scarcity (0 = ignore scarcity). */
  scarcityExp: number;
  diversity: number;
  /** Bonus for each resource the bot does not yet produce. */
  newResource: number;
  harborGeneric: number;
  harborSpecific: number;
  /** Goal values (before shortfall discount). */
  goalCity: number;
  goalSettlement: number;
  goalDev: number;
  goalRoad: number;
  /** Extra value of a settlement spot per point of vertex score. */
  settleScore: number;
  /** Value of a city per weighted pip of its settlement. */
  cityPips: number;
  /** Value lost per card still missing for a goal. */
  shortfall: number;
  /** Settlement-spot value lost per road needed to reach it. */
  roadDist: number;
  maxRoadDist: number;
  /** Robber: weight of an opponent's pips, and of the opponent's lead. */
  robberPips: number;
  robberLeader: number;
  robberSelf: number;
  /** Do not help a player at or above this public score. */
  tradeLeaderVp: number;
  maxOffersPerTurn: number;
  /** Play monopoly only if opponents hold at least this many cards. */
  monopolyMinOthers: number;
  /** Spend cards on anything useful when holding at least this many (robber risk). */
  dumpHand: number;
}

export const DEFAULT_WEIGHTS: Weights = {
  resource: { wood: 1, brick: 1, wool: 0.7, grain: 1.1, ore: 1.1 },
  scarcityExp: 1,
  diversity: 1.2,
  newResource: 1.5,
  harborGeneric: 1.5,
  harborSpecific: 0.25,
  goalCity: 10,
  goalSettlement: 12,
  goalDev: 6,
  goalRoad: 4,
  settleScore: 0.5,
  cityPips: 0.5,
  shortfall: 0.25,
  roadDist: 2,
  maxRoadDist: 3,
  robberPips: 1,
  robberLeader: 0.35,
  robberSelf: 8,
  tradeLeaderVp: 8,
  maxOffersPerTurn: 3,
  monopolyMinOthers: 8,
  dumpHand: 8,
};
