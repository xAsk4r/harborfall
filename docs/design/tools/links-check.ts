// What must hold for the card links. Used by the generator of card-links.md and by the picture tests.
import { BOONS, type DevCard } from '../../../src/engine';
import { newTable } from '../../../src/ui/table/model';
import {
  BOON_CARDS,
  COLORS,
  DECK_COLOR,
  DEV_CARDS,
  PLAYING,
  colorOf,
  packing,
  type CardColor,
  type Link,
} from '../prototypes/links';

const sum = (ls: readonly Link[]): number => ls.reduce((n, l) => n + l.copies, 0);

export interface LinkReport {
  readonly problems: readonly string[];
  readonly totals: Readonly<Record<CardColor, number>>;
  readonly review: readonly string[];
}
export function checkLinks(): LinkReport {
  const problems: string[] = [];
  const totals: Record<CardColor, number> = { green: 0, blue: 0, yellow: 0, red: 0 };
  const taken = new Map<string, string>();
  const review: string[] = [];
  const see = (id: string, color: CardColor, links: readonly Link[]) => {
    if (links.length === 0) problems.push(`${id}: no link`);
    totals[color] += sum(links);
    for (const l of links) {
      for (const face of [l.face, ...(l.instead ? [l.instead] : [])]) {
        const key = `${color} ${face}`;
        const other = taken.get(key);
        if (other !== undefined && other !== id)
          problems.push(`${key} stands for ${other} and ${id}`);
        taken.set(key, id);
      }
      if (l.status === 'review') review.push(`${id} ${color} ${l.face} x${l.copies}`);
    }
  };
  for (const b of BOONS) {
    const entry = BOON_CARDS[b.id];
    if (entry === undefined) {
      problems.push(`${b.id}: missing`);
      continue;
    }
    if (colorOf(b.id) !== DECK_COLOR[b.deck]) problems.push(`${b.id}: colour of another deck`);
    if (sum(entry.links) !== b.count)
      problems.push(`${b.id}: ${sum(entry.links)} copies, the game has ${b.count}`);
    see(b.id, DECK_COLOR[b.deck], entry.links);
  }
  for (const [players, extra] of [
    [4, false],
    [6, true],
  ] as const) {
    const deck = newTable(Array<string>(players).fill(''), 'base', () => 0.5).devDeck;
    for (const [id, c] of Object.entries(DEV_CARDS) as [DevCard, (typeof DEV_CARDS)[DevCard]][]) {
      const have = sum(c.links) + (extra ? sum(c.more ?? []) : 0);
      const want = deck.filter((d) => d === id).length;
      if (have !== want)
        problems.push(`${id}: ${have} copies for ${players}, the game has ${want}`);
    }
  }
  for (const [id, c] of Object.entries(DEV_CARDS)) see(id, 'red', c.links);
  // every rank of a playing card means one thing, and the decks hold the whole bank
  const ranks = Object.values(PLAYING).flat();
  if (new Set(ranks).size !== 13 || ranks.length !== 13)
    problems.push('ranks do not cover a deck once');
  for (const game of ['base', 'expansion'] as const)
    for (const players of [2, 3, 4, 5, 6]) {
      const p = packing(game, players);
      if (Object.values(p.spare).some((n) => n < 0))
        problems.push(`${game} ${players}: too few decks`);
      const out = COLORS.reduce((n, c) => n + p.aside[c].reduce((m, x) => m + x.n, 0), 0);
      const used = game === 'expansion' ? 54 : players > 4 ? 34 : 25;
      if (out + used !== 100 * p.boxes)
        problems.push(`${game} ${players}: ${out} set aside of ${p.boxes} boxes`);
    }
  return { problems, totals, review };
}
