import { TRACKS } from '../expansion/types';
import { handTotal } from '../state';
import type { GameState } from '../types';
import type { TableState } from './types';

/** Phases and choices that wait for cards: a table never enters them. */
const CARD_PHASES = ['discard', 'steal', 'gold'];
const MAP_CHOICES = ['pillage', 'relocate', 'surrender', 'capital'];

/** Table-only invariants: the device holds no card and waits for none. */
export function tableInvariants(s: GameState, t: TableState): string[] {
  const bad: string[] = [];
  const x = s.exp;
  if (s.players.some((p) => handTotal(p.hand) + p.devCards.length + p.newDevCards.length > 0))
    bad.push('a table hand holds cards');
  if (s.devDeck.length > 0) bad.push('a table has a development deck');
  if (x !== undefined) {
    if (TRACKS.some((k) => x.decks[k].length > 0)) bad.push('a table has a progress deck');
    if ([...x.boons, ...x.boonVp].some((h) => h.length > 0))
      bad.push('a table holds progress cards');
    if (x.choice !== null && !MAP_CHOICES.includes(x.choice.kind))
      bad.push(`a table waits for ${x.choice.kind}`);
  }
  if (CARD_PHASES.includes(s.phase)) bad.push(`a table waits in ${s.phase}`);
  if (s.trade !== null) bad.push('a table has a trade');
  if (t.points.length !== s.players.length || t.points.some((n) => !Number.isInteger(n) || n < 0))
    bad.push('added points');
  return bad;
}
