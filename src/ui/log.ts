import type { GameEvent, PlayerId } from '../engine';
import {
  boonName,
  cardName,
  comName,
  devName,
  fmtHand,
  playerName as colourName,
  resName,
  t,
  terrainName,
  trackName,
} from './i18n';

/**
 * One Arabic line for an engine event, or null for events that need no log entry. In a seafaring
 * game (`sea`) the longest road is a route of roads and ships. A table has names of its own.
 */
export function describeEvent(
  ev: GameEvent,
  sea = false,
  playerName: (p: PlayerId) => string = colourName,
): string | null {
  switch (ev.type) {
    case 'setup_settlement_placed':
      return t('log.setupSettlement', { name: playerName(ev.player) });
    case 'setup_road_placed':
      return t('log.setupRoad', { name: playerName(ev.player) });
    case 'setup_resources_granted':
      return fmtHand(ev.resources)
        ? t('log.setupGrant', { name: playerName(ev.player), hand: fmtHand(ev.resources) })
        : null;
    case 'turn_started':
      return t('log.turn', { name: playerName(ev.player) });
    case 'dice_rolled':
      return t('log.dice', {
        name: playerName(ev.player),
        a: ev.dice[0],
        b: ev.dice[1],
        sum: ev.dice[0] + ev.dice[1],
      });
    case 'resources_produced':
      return t('log.produced', {
        name: playerName(ev.player),
        n: ev.amount,
        res: resName(ev.resource),
      });
    case 'production_blocked':
      return t('log.blocked', { res: resName(ev.resource) });
    case 'bank_partial_payout':
      return t('log.partial', { res: resName(ev.resource) });
    case 'player_discarded':
      return t('log.discarded', { name: playerName(ev.player), n: ev.count });
    case 'robber_moved':
      return t('log.robber', { name: playerName(ev.player) });
    case 'card_stolen':
      return ev.resource === null
        ? t('log.stolen', { thief: playerName(ev.thief), victim: playerName(ev.victim) })
        : t('log.stolenKnown', {
            thief: playerName(ev.thief),
            victim: playerName(ev.victim),
            res: resName(ev.resource),
          });
    case 'built':
      return t(`log.${ev.piece}`, { name: playerName(ev.player) });
    case 'bank_traded':
      return t('log.bank', {
        name: playerName(ev.player),
        n: ev.ratio,
        give: resName(ev.give),
        receive: resName(ev.receive),
      });
    case 'dev_card_bought':
      return ev.card === null
        ? t('log.devBought', { name: playerName(ev.player) })
        : t('log.devBoughtKnown', { name: playerName(ev.player), card: devName(ev.card) });
    case 'dev_card_played':
      return t('log.devPlayed', { name: playerName(ev.player), card: devName(ev.card) });
    case 'resources_gained':
      return t('log.gained', { name: playerName(ev.player), hand: fmtHand(ev.resources) });
    case 'monopoly_taken':
      return t('log.monopoly', {
        name: playerName(ev.player),
        n: ev.amount,
        res: resName(ev.resource),
      });
    case 'trade_proposed':
      return t('log.tradeProposed', { name: playerName(ev.player) });
    case 'trade_answered':
      return t(ev.accepted ? 'log.tradeYes' : 'log.tradeNo', { name: playerName(ev.player) });
    case 'trade_countered':
      return t('log.tradeCounter', { name: playerName(ev.player) });
    case 'trade_completed':
      return t('log.tradeDone', { name: playerName(ev.player), partner: playerName(ev.partner) });
    case 'trade_cancelled':
      return t('log.tradeCancel');
    case 'longest_road_changed':
      return ev.holder === null
        ? t(sea ? 'log.longestRouteNone' : 'log.longestNone')
        : t(sea ? 'log.longestRoute' : 'log.longest', { name: playerName(ev.holder) });
    case 'largest_army_changed':
      return ev.holder === null
        ? t('log.largestNone')
        : t('log.largest', { name: playerName(ev.holder) });
    case 'game_won':
      return t('log.won', { name: playerName(ev.player) });
    // ---- seafaring ----
    case 'setup_ship_placed':
      return t('log.setupShip', { name: playerName(ev.player) });
    case 'ship_built':
      return t('log.ship', { name: playerName(ev.player) });
    case 'ship_moved':
      return t('log.shipMoved', { name: playerName(ev.player) });
    case 'pirate_moved':
      return t('log.pirate', { name: playerName(ev.player) });
    case 'hex_revealed':
      return t('log.revealed', { name: playerName(ev.player), terrain: terrainName(ev.terrain) });
    case 'gold_picked':
      return t('log.gold', { name: playerName(ev.player), res: resName(ev.resource) });
    case 'island_bonus':
      return t('log.island', { name: playerName(ev.player), n: ev.points });
    // ---- expansion ----
    case 'omen_rolled':
      return ev.face === 'sail'
        ? t('log.omen.sail')
        : t('log.omen.gate', { track: trackName(ev.face) });
    case 'raiders_advanced':
      return t('log.raiders', { n: ev.position });
    case 'raiders_attack':
      return t(ev.defended ? 'log.raidWon' : 'log.raidLost', { s: ev.strength, d: ev.defense });
    case 'guardian_awarded':
      return t('log.guardian', { name: playerName(ev.player) });
    case 'city_pillaged':
      return t('log.pillaged', { name: playerName(ev.player) });
    case 'boon_drawn':
      return ev.card === null
        ? t('log.boonDrawn', { name: playerName(ev.player), deck: trackName(ev.track) })
        : t('log.boonDrawnKnown', { name: playerName(ev.player), card: boonName(ev.card) });
    case 'boon_revealed':
      return t('log.boonRevealed', { name: playerName(ev.player), card: boonName(ev.card) });
    case 'boon_played':
      return t('log.boonPlayed', { name: playerName(ev.player), card: boonName(ev.card) });
    case 'boon_discarded':
      return t('log.boonDiscarded', { name: playerName(ev.player) });
    case 'boon_taken':
      return t('log.boonTaken', { thief: playerName(ev.thief), victim: playerName(ev.victim) });
    case 'cards_given':
      return t('log.cardsGiven', { name: playerName(ev.player), n: ev.count });
    case 'cards_claimed':
      return t('log.claimed', {
        name: playerName(ev.player),
        n: ev.amount,
        card: cardName(ev.card),
      });
    case 'caravan_placed':
      return t('log.caravan', { name: playerName(ev.player) });
    case 'capital_claimed':
      return t('log.capital', { name: playerName(ev.player), track: trackName(ev.track) });
    case 'tokens_swapped':
      return t('log.swapped', { name: playerName(ev.player) });
    case 'road_removed':
      return t('log.roadRemoved', { name: playerName(ev.player) });
    case 'commodities_produced':
      return t('log.commodities', {
        name: playerName(ev.player),
        n: ev.amount,
        com: comName(ev.commodity),
      });
    case 'commodity_stolen':
      return t('log.stolen', { thief: playerName(ev.thief), victim: playerName(ev.victim) });
    case 'improved':
      return t('log.improved', {
        name: playerName(ev.player),
        track: trackName(ev.track),
        n: ev.level,
      });
    case 'knight_built':
      return t('log.knightBuilt', { name: playerName(ev.player) });
    case 'knight_activated':
      return t('log.knightActive', { name: playerName(ev.player) });
    case 'knight_promoted':
      return t('log.knightPromoted', { name: playerName(ev.player), n: ev.level });
    case 'knight_moved':
      return t('log.knightMoved', { name: playerName(ev.player) });
    case 'knight_displaced':
      return t('log.knightDisplaced', {
        name: playerName(ev.player),
        victim: playerName(ev.victim),
      });
    case 'knights_deactivated':
      return t('log.deactivated');
    case 'rampart_built':
      return t('log.rampart', { name: playerName(ev.player) });
    case 'exchanged':
      return t('log.bank', {
        name: playerName(ev.player),
        n: ev.ratio,
        give: cardName(ev.give),
        receive: cardName(ev.receive),
      });
    case 'academy_resource':
      return t('log.academy', { name: playerName(ev.player), res: resName(ev.resource) });
    // ---- table ----
    case 'boon_due':
      return ev.track === null
        ? t('log.boonAny', { name: playerName(ev.player) })
        : t('log.boonDrawn', { name: playerName(ev.player), deck: trackName(ev.track) });
    case 'gold_due':
      return t('log.anyCard', { name: playerName(ev.player), n: ev.count });
    case 'academy_due':
      return t('log.anyCard', { name: playerName(ev.player), n: 1 });
    case 'rob_due':
      return t('log.rob', {
        name: playerName(ev.player),
        names: ev.victims.map(playerName).join(t('log.sep')),
      });
    case 'points_added':
      return t(ev.amount > 0 ? 'log.pointsAdded' : 'log.pointsTaken', {
        name: playerName(ev.player),
        n: Math.abs(ev.amount),
      });
    case 'corrected':
      return t('log.corrected', { name: playerName(ev.player) });
    default:
      return null; // phase_changed, commodity_blocked and relocation need no line
  }
}
