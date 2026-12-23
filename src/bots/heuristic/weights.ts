import type { BoonId, Resource } from '../../engine';

/** Expansion-mode numbers (knights, tracks, progress cards). */
export interface ExpansionWeights {
  /** Setup: bonus per pip of forest, pasture and mountains (a city turns them into commodities). */
  commodityPips: number;
  /** Raider ship position from which knights are activated (0..6). */
  activateAt: number;
  /** Own total knight strength wanted: max(2, ceil(cities on the board / knightDiv)). */
  knightDiv: number;
  /** Bonus for racing a track toward a capital (level 3 -> 4, or 4 -> 5 against a holder). */
  trackRace: number;
  /** Penalty for improving a track whose capital is out of reach. */
  trackDead: number;
  /** Weight of a track's commodity pips when choosing which track to raise. */
  trackPips: number;
  /** A progress-card play must be worth at least this much (otherwise the card is held). */
  playMin: number;
  /** Fate Weaver: play only when the best dice beat an average roll by this much. */
  fateMin: number;
  /** Build a rampart while holding at least this many cards. */
  rampartHand: number;
  /** Commodities kept for improvements before the surplus is exchanged. */
  exchangeKeep: number;
  /** How much each progress card is worth when choosing which to take or discard. */
  boon: Record<BoonId, number>;
  /** Deck order when drawing a card of choice. */
  deckOrder: readonly ('commerce' | 'council' | 'academy')[];
}

/** Seafaring numbers. Read only when the module is on, so they never change other games. */
export interface SeaWeights {
  /** Value of a gold pip next to a pip of grain. */
  gold: number;
  /** Extra value of a spot that pays the island bonus. */
  island: number;
  /** More on top while the player has not been paid any bonus. */
  firstIsland: number;
  /** Replace `island` and `firstIsland` in expansion games. */
  islandExp: number;
  firstIslandExp: number;
  /** Setup: cost of putting the second building on a different island. */
  spread: number;
  /** Spot value lost per road or ship needed to reach it. */
  dist: number;
  /** Spots further than this many pieces are ignored. */
  maxDist: number;
  /** Path cost of building a settlement just to change between road and ship. */
  switchCost: number;
  /** Extra path cost of a ship edge the pirate holds. */
  pirateCost: number;
  /** Value of a hidden hex a corner would turn up. */
  explore: number;
  /** Goal value of heading into unexplored water (before the hidden hexes are added). */
  frontier: number;
  /** Multiplies the island bonus expected from unexplored land (at the odds a hex is land). */
  prize: number;
  /** Setup: weight of the island or frontier that can be reached from a corner. */
  coast: number;
  /** Goal value of extending the route during a longest-route race. */
  route: number;
  /** The race starts this many pieces short of taking the award. */
  routeReach: number;
  /** A ship move must gain more than this; per route segment gained while racing. */
  moveGain: number;
  moveRoute: number;
  /** Pirate: per opposing ship beside it, for a steal, and per own ship beside it. */
  pirate: number;
  steal: number;
  pirateSelf: number;
  /** Do not help a player this close to the target. */
  leaderMargin: number;
}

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
  exp: ExpansionWeights;
  sea: SeaWeights;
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
  maxOffersPerTurn: 1,
  monopolyMinOthers: 8,
  dumpHand: 8,
  exp: {
    commodityPips: 0.35,
    activateAt: 4,
    knightDiv: 3,
    trackRace: 6,
    trackDead: 8,
    trackPips: 0.5,
    playMin: 2,
    fateMin: 0.8,
    rampartHand: 6,
    exchangeKeep: 5,
    deckOrder: ['academy', 'council', 'commerce'],
    boon: {
      fate_weaver: 3,
      scaffold: 2,
      mason_guild: 2,
      star_chart: 3,
      canal_works: 4,
      healers_hall: 6,
      deep_shaft: 4,
      great_codex: 0,
      paved_way: 3,
      forge_master: 4,
      dock_levy: 2,
      grand_broker: 5,
      caravan: 5,
      trade_winds: 2,
      harvest_claim: 4,
      guild_claim: 3,
      tax_collector: 4,
      royal_charter: 0,
      turncoat: 3,
      envoy: 2,
      palace_plot: 2,
      agitator: 3,
      informant: 3,
      rally: 3,
      royal_feast: 5,
    },
  },
  sea: {
    gold: 1.2,
    island: 9,
    firstIsland: 12,
    islandExp: 9,
    firstIslandExp: 12,
    spread: 6,
    dist: 1.2,
    maxDist: 7,
    switchCost: 3,
    pirateCost: 3,
    explore: 2.5,
    frontier: 3,
    prize: 2.5,
    coast: 2,
    route: 8,
    routeReach: 2,
    moveGain: 0.5,
    moveRoute: 1,
    pirate: 1.5,
    steal: 2,
    pirateSelf: 4,
    leaderMargin: 3,
  },
};
