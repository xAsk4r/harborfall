import { specialBuilder } from '../core';
import { mainExtras } from '../expansion/legal';
import { builds } from '../legal';
import { seaLegal } from '../sea/legal';
import type { Action, ActionType, GameState, PlayerId } from '../types';
import { canDeclare, dispatchTable } from './actions';
import { HAND_CARDS } from './types';

/** What the special building phase sells: pieces and levels, no moves and no cards. */
const SOLD: ReadonlySet<ActionType> = new Set<ActionType>([
  'build_road',
  'build_ship',
  'build_settlement',
  'build_city',
  'build_rampart',
  'build_knight',
  'activate_knight',
  'promote_knight',
  'improve',
]);

function specialBuilds(s: GameState, player: PlayerId): Action[] {
  // the same offers as on this player's own turn
  const own: GameState = { ...s, phase: 'main', current: player };
  const all = [
    ...builds(own, player),
    ...(own.exp === undefined ? [] : mainExtras(own, player)),
    ...(own.sea === undefined ? [] : seaLegal(own, player, [])),
  ];
  return all.filter((a) => SOLD.has(a.type));
}

/**
 * Table moves on top of the usual list. `add_points` and `correct` are possible everywhere at any
 * time and are left out: `applyAction` judges them.
 */
export function tableLegal(s: GameState, player: PlayerId): Action[] {
  const out: Action[] = specialBuilder(s, player) ? specialBuilds(s, player) : [];
  if (player !== s.current) return out;
  if (s.phase === 'main') {
    for (const card of HAND_CARDS) {
      const a: Action = { type: 'play_by_hand', player, card };
      const r = dispatchTable(s, a);
      if (r !== undefined && !('error' in r)) out.push(a);
    }
  }
  if ((s.phase === 'roll' || s.phase === 'main') && canDeclare(s))
    out.push({ type: 'declare_win', player });
  return out;
}
