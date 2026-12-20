import { cardCount } from './expansion/util';
import { handTotal } from './state';
import type { CommodityHand, PublicExpansion } from './expansion/types';
import type { GameEvent, GameState, PlayerId, PlayerState, PlayerView } from './types';

/** Redacted state for one player: others' hands are counts, deck order and RNG are hidden. */
export function viewFor(state: GameState, viewer: PlayerId): PlayerView {
  const { rng: _rng, devDeck, players, exp, ...rest } = state;
  void _rng;
  const { commodities, ...pub } = exp ?? { commodities: [] };
  return {
    ...rest,
    ...(exp !== undefined
      ? { exp: pub as PublicExpansion, myCommodities: commodities[viewer] as CommodityHand }
      : {}),
    viewer,
    devDeckCount: devDeck.length,
    me: players[viewer] as PlayerState,
    others: players.flatMap((p, i) =>
      i === viewer
        ? []
        : [
            {
              id: i as PlayerId,
              handCount: exp !== undefined ? cardCount(state, i as PlayerId) : handTotal(p.hand),
              devCardCount: p.devCards.length + p.newDevCards.length,
              piecesLeft: p.piecesLeft,
              knightsPlayed: p.knightsPlayed,
            },
          ],
    ),
  };
}

/** Hides what `viewer` must not learn (the stolen card, unless they were involved). */
export function redactEvent(event: GameEvent, viewer: PlayerId): GameEvent {
  if (event.type === 'card_stolen' && viewer !== event.thief && viewer !== event.victim) {
    return { ...event, resource: null };
  }
  if (event.type === 'commodity_stolen' && viewer !== event.thief && viewer !== event.victim) {
    return { ...event, commodity: null };
  }
  if (event.type === 'dev_card_bought' && viewer !== event.player) return { ...event, card: null };
  return event;
}
