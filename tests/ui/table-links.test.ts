import { describe, expect, it } from 'vitest';
import { BOONS, DEV_DECK, bankSupply, createGame, devSupply, type DevCard } from '../../src/engine';
import {
  BOON_CARDS,
  COLORS,
  DECK_COLOR,
  DEV_CARDS,
  PER_BOX,
  PLAYING,
  linkOf,
  packing,
  type CardColor,
  type Link,
} from '../../src/ui/table/links';

const copies = (links: readonly Link[]): number => links.reduce((n, l) => n + l.copies, 0);
const devs = Object.keys(DEV_CARDS) as DevCard[];

describe('the real cards that stand for the cards of the game', () => {
  it('has a link for every progress card, with as many copies as the game', () => {
    expect(Object.keys(BOON_CARDS).sort()).toEqual(BOONS.map((b) => b.id).sort());
    for (const b of BOONS) expect([b.id, copies(BOON_CARDS[b.id].links)]).toEqual([b.id, b.count]);
  });

  it('has a link for every development card, for four and for six players', () => {
    expect([...devs].sort()).toEqual(DEV_DECK.map(([id]) => id).sort());
    const real = createGame({ seed: 1 }).devDeck;
    for (const id of devs) {
      const { links, more } = DEV_CARDS[id];
      expect([id, copies(links)]).toEqual([id, real.filter((d) => d === id).length]);
      expect([id, copies(links)]).toEqual([id, devSupply(id, 4)]);
      expect([id, copies(links) + copies(more ?? [])]).toEqual([id, devSupply(id, 6)]);
    }
  });

  it('gives every coloured card one meaning', () => {
    const taken = new Map<string, string>();
    const see = (id: string, color: CardColor, links: readonly Link[]) => {
      expect(links.length).toBeGreaterThan(0);
      for (const l of links) {
        const key = `${color} ${l.face}`;
        expect(`${key}: ${taken.get(key) ?? id}`).toBe(`${key}: ${id}`);
        taken.set(key, id);
      }
    };
    for (const b of BOONS) {
      expect(linkOf(b.id).color).toBe(DECK_COLOR[b.deck]);
      see(b.id, DECK_COLOR[b.deck], BOON_CARDS[b.id].links);
    }
    for (const id of devs) see(id, 'red', DEV_CARDS[id].links);
  });

  it('asks one classic box for no more copies of a card than it holds', () => {
    for (const { links } of [...Object.values(BOON_CARDS), ...Object.values(DEV_CARDS)])
      for (const { face } of links)
        expect([face, copies(links.filter((l) => l.face === face)) <= PER_BOX(face)]).toEqual([
          face,
          true,
        ]);
    for (const players of [2, 6]) expect(packing('expansion', players).boxes).toBe(1);
    expect([packing('base', 4).boxes, packing('base', 6).boxes]).toEqual([1, 2]);
  });

  it('gives every rank of the playing cards one meaning', () => {
    const ranks = Object.values(PLAYING).flat();
    expect(ranks).toHaveLength(13);
    expect(new Set(ranks).size).toBe(13);
  });

  it('counts decks and boxes that hold everything', () => {
    expect([bankSupply('ore', 4), bankSupply('ore', 6)]).toEqual([19, 24]);
    expect([bankSupply('scroll', 4), bankSupply('scroll', 6)]).toEqual([12, 18]);
    for (const game of ['base', 'expansion'] as const)
      for (const players of [2, 3, 4, 5, 6]) {
        const p = packing(game, players);
        expect(Object.values(p.spare).every((n) => n >= 0)).toBe(true);
        const aside = COLORS.reduce((n, c) => n + p.aside[c].reduce((m, x) => m + x.n, 0), 0);
        const inPlay = game === 'expansion' ? 54 : players > 4 ? 34 : 25;
        expect([game, players, aside + inPlay]).toEqual([game, players, 100 * p.boxes]);
      }
  });
});
