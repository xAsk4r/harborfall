import { COMMODITY_SUPPLY, type ExpansionState } from './types';

/** Fresh expansion state for a new game. */
export function createExpansion(playerCount: number): ExpansionState {
  const zero = () => ({ fabric: 0, ingot: 0, scroll: 0 });
  return {
    commodities: Array.from({ length: playerCount }, zero),
    commodityBank: {
      fabric: COMMODITY_SUPPLY,
      ingot: COMMODITY_SUPPLY,
      scroll: COMMODITY_SUPPLY,
    },
    improvements: Array.from({ length: playerCount }, () => ({
      commerce: 0,
      council: 0,
      academy: 0,
    })),
    knights: [],
    raiders: 0,
    attacked: false,
    ramparts: [],
    medals: Array.from({ length: playerCount }, () => 0),
    metropolis: { commerce: null, council: null, academy: null },
    choice: null,
    resume: 'main',
    rollTotal: 0,
    lastOmen: null,
  };
}
