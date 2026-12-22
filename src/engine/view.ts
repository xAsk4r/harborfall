import { cardCount } from './expansion/util';
import { handTotal } from './state';
import { seaView } from './sea/view';
import type { CommodityHand, ExpansionState, PublicExpansion } from './expansion/types';
import type { GameEvent, GameState, PlayerId, PlayerState, PlayerView } from './types';

/** Redacted state for one player: others' hands are counts, deck order and RNG are hidden. */
export function viewFor(state: GameState, viewer: PlayerId): PlayerView {
  const { rng: _rng, devDeck, players, exp, sea, ...rest } = state;
  void _rng;
  return {
    ...rest,
    ...(sea !== undefined ? seaView(state) : {}),
    ...(exp !== undefined ? expansionView(state, exp, viewer) : {}),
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

/** Public expansion info, the viewer's own hidden cards, and what a prompt lets them look at. */
function expansionView(state: GameState, exp: ExpansionState, viewer: PlayerId) {
  const { commodities, decks, boons, ...pub } = exp;
  const publicExp: PublicExpansion = {
    ...pub,
    deckCounts: {
      commerce: decks.commerce.length,
      council: decks.council.length,
      academy: decks.academy.length,
    },
    boonCounts: boons.map((h) => h.length),
  };
  const c = exp.choice;
  // Grand Broker sees the target's resources and commodities; Informant only progress cards
  const peek =
    c?.kind === 'take' && c.by === viewer
      ? {
          hand: (state.players[c.from] as PlayerState).hand,
          commodities: commodities[c.from] as CommodityHand,
        }
      : c?.kind === 'spy' && c.by === viewer
        ? { boons: boons[c.from] ?? [] }
        : null;
  return {
    exp: publicExp,
    myCommodities: commodities[viewer] as CommodityHand,
    myBoons: boons[viewer] ?? [],
    ...(peek !== null ? { peek } : {}),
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
  if ((event.type === 'boon_drawn' || event.type === 'boon_discarded') && viewer !== event.player)
    return { ...event, card: null };
  if (event.type === 'boon_taken' && viewer !== event.thief && viewer !== event.victim)
    return { ...event, card: null };
  return event;
}
