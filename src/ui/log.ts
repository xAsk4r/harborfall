import { type GameEvent } from '../engine';
import { devName, fmtHand, playerName, resName, t } from './i18n';

/** One Arabic line for an engine event, or null for events that need no log entry. */
export function describeEvent(ev: GameEvent): string | null {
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
        ? t('log.longestNone')
        : t('log.longest', { name: playerName(ev.holder) });
    case 'largest_army_changed':
      return ev.holder === null
        ? t('log.largestNone')
        : t('log.largest', { name: playerName(ev.holder) });
    case 'game_won':
      return t('log.won', { name: playerName(ev.player) });
    default:
      return null; // phase_changed and expansion events have no log line yet
  }
}
