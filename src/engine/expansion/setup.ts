import { shuffle } from '../rng';
import { BOONS, type BoonId } from './progressCards';
import { COMMODITY_SUPPLY, TRACKS, type ExpansionState, type Track } from './types';

/** Fresh expansion state; shuffles the three progress decks with `rng`, or leaves them empty. */
export function createExpansion(
  playerCount: number,
  rng: number,
  withDecks: boolean,
): [ExpansionState, number] {
  const zero = () => ({ fabric: 0, ingot: 0, scroll: 0 });
  let r = rng;
  const decks: Record<Track, BoonId[]> = { commerce: [], council: [], academy: [] };
  for (const track of withDecks ? TRACKS : []) {
    const bag = BOONS.filter((b) => b.deck === track).flatMap((b) =>
      Array<BoonId>(b.count).fill(b.id),
    );
    [decks[track], r] = shuffle(r, bag);
  }
  const exp: ExpansionState = {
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
    decks,
    boons: Array.from({ length: playerCount }, () => []),
    boonVp: Array.from({ length: playerCount }, () => []),
    caravan: null,
    turnFx: { discount: false, winds: [] },
  };
  return [exp, r];
}
