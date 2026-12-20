import { describe, expect, it } from 'vitest';
import { TOPOLOGY, type DevCard, type GameState } from '../../src/engine';
import {
  build,
  chain,
  errorCode,
  give,
  hand,
  mainState,
  must,
  rigRoll,
  setHand,
  withDev,
} from './helpers';

const dev = { ore: 1, wool: 1, grain: 1 };

describe('buy_dev_card', () => {
  it('pays, takes the top card, hides it as new', () => {
    const s = give(mainState(), 0, dev);
    const top = s.devDeck[s.devDeck.length - 1] as DevCard;
    const r = must(s, { type: 'buy_dev_card', player: 0 });
    expect(r.state.devDeck).toHaveLength(24);
    expect(r.state.players[0]?.newDevCards).toEqual([top]);
    expect(r.state.players[0]?.devCards).toEqual([]);
    expect(r.state.players[0]?.hand).toEqual(hand());
    expect(r.state.bank).toMatchObject({ ore: 20, wool: 20, grain: 20 });
  });
  it('rejects without cards, with an empty deck, out of phase', () => {
    expect(errorCode(mainState(), { type: 'buy_dev_card', player: 0 })).toBe('CANNOT_AFFORD');
    expect(
      errorCode({ ...give(mainState(), 0, dev), devDeck: [] }, { type: 'buy_dev_card', player: 0 }),
    ).toBe('BANK_EMPTY');
    expect(
      errorCode(
        { ...give(mainState(), 0, dev), phase: 'roll' },
        { type: 'buy_dev_card', player: 0 },
      ),
    ).toBe('WRONG_PHASE');
  });
  it('a card cannot be played the turn it was bought; it can on the next turn', () => {
    let s = give({ ...mainState(), devDeck: ['monopoly'] }, 0, dev);
    s = must(s, { type: 'buy_dev_card', player: 0 }).state;
    expect(errorCode(s, { type: 'play_monopoly', player: 0, resource: 'ore' })).toBe(
      'DEV_CARD_RULE',
    );
    s = must(s, { type: 'end_turn', player: 0 }).state;
    expect(s.players[0]?.devCards).toEqual(['monopoly']);
    s = { ...s, phase: 'main', current: 0 };
    expect(must(s, { type: 'play_monopoly', player: 0, resource: 'ore' }).state.devPlayed).toBe(
      true,
    );
  });
  it('a victory point card counts immediately and can win the game', () => {
    let s = give({ ...mainState(), devDeck: ['victory_point'] }, 0, dev);
    for (const v of [1, 5, 9, 13]) s = build(s, v * 2, 0, 'city'); // 8 points
    s = build(s, 51, 0); // 9 points
    const r = must(s, { type: 'buy_dev_card', player: 0 });
    expect(r.state.winner).toBe(0);
    expect(r.state.phase).toBe('game_over');
  });
});

describe('playing cards', () => {
  it('one per turn; needs the card; only in main (knight also before the roll)', () => {
    let s = withDev(mainState(), 0, ['monopoly', 'monopoly', 'knight']);
    s = must(s, { type: 'play_monopoly', player: 0, resource: 'wood' }).state;
    expect(errorCode(s, { type: 'play_monopoly', player: 0, resource: 'wood' })).toBe(
      'DEV_CARD_RULE',
    );
    expect(errorCode(s, { type: 'play_knight', player: 0 })).toBe('DEV_CARD_RULE');
    expect(errorCode(mainState(), { type: 'play_knight', player: 0 })).toBe('DEV_CARD_RULE');
    expect(
      errorCode(
        { ...withDev(mainState(), 0, ['monopoly']), phase: 'roll' },
        { type: 'play_monopoly', player: 0, resource: 'wood' },
      ),
    ).toBe('WRONG_PHASE');
    expect(errorCode(withDev(mainState(), 0, ['knight']), { type: 'play_knight', player: 1 })).toBe(
      'NOT_YOUR_TURN',
    );
  });

  it('knight before rolling: robber flow, then back to roll', () => {
    let s = withDev({ ...mainState(), phase: 'roll' }, 0, ['knight']);
    s = must(s, { type: 'play_knight', player: 0 }).state;
    expect(s.phase).toBe('move_robber');
    expect(s.players[0]?.knightsPlayed).toBe(1);
    s = must(s, { type: 'move_robber', player: 0, hex: (s.robber + 1) % 19 }).state;
    expect(s.phase).toBe('roll');
    expect(must(rigRoll(s, 6), { type: 'roll_dice', player: 0 }).state.phase).toBe('main');
  });

  it('knight in main: steals from a victim, returns to main', () => {
    let s = withDev(mainState(), 0, ['knight']);
    s = build(s, TOPOLOGY.hexVertices[0]?.[0] as number, 1);
    s = setHand(s, 1, hand({ ore: 1 }));
    s = must(s, { type: 'play_knight', player: 0 }).state;
    s = must(s, { type: 'move_robber', player: 0, hex: 0 }).state;
    expect(s.phase).toBe('steal');
    s = must(s, { type: 'steal', player: 0, victim: 1 }).state;
    expect(s.phase).toBe('main');
    expect(s.players[0]?.hand.ore).toBe(1);
  });

  it('road building: two free roads, then back to main', () => {
    const c = chain(20, 3);
    let s = withDev(build(mainState(), 20, 0), 0, ['road_building']);
    s = must(s, { type: 'play_road_building', player: 0 }).state;
    expect(s.phase).toBe('road_building');
    expect(errorCode(s, { type: 'build_settlement', player: 0, vertex: 30 })).toBe('WRONG_PHASE');
    s = must(s, { type: 'build_road', player: 0, edge: c.es[0] as number }).state;
    expect(s.phase).toBe('road_building');
    s = must(s, { type: 'build_road', player: 0, edge: c.es[1] as number }).state;
    expect(s.phase).toBe('main');
    expect(s.players[0]?.hand).toEqual(hand()); // free
    expect(s.players[0]?.piecesLeft.road).toBe(13);
  });

  it('road building ends early with one road piece, and is refused with none', () => {
    const c = chain(20, 3);
    const lowRoads =
      (n: number) =>
      (s: GameState): GameState => ({
        ...s,
        players: s.players.map((p, i) =>
          i === 0 ? { ...p, piecesLeft: { ...p.piecesLeft, road: n } } : p,
        ),
      });
    let s = lowRoads(1)(withDev(build(mainState(), 20, 0), 0, ['road_building']));
    s = must(s, { type: 'play_road_building', player: 0 }).state;
    s = must(s, { type: 'build_road', player: 0, edge: c.es[0] as number }).state;
    expect(s.phase).toBe('main');
    expect(
      errorCode(lowRoads(0)(withDev(build(mainState(), 20, 0), 0, ['road_building'])), {
        type: 'play_road_building',
        player: 0,
      }),
    ).toBe('DEV_CARD_RULE');
    expect(
      errorCode(withDev(mainState(), 0, ['road_building']), {
        type: 'play_road_building',
        player: 0,
      }),
    ).toBe('DEV_CARD_RULE'); // nowhere to build
  });

  it('year of plenty: takes two cards from the bank; refuses what the bank lacks', () => {
    const s0 = withDev(mainState(), 0, ['year_of_plenty']);
    const r = must(s0, { type: 'play_year_of_plenty', player: 0, resources: ['ore', 'ore'] });
    expect(r.state.players[0]?.hand).toEqual(hand({ ore: 2 }));
    expect(r.state.bank.ore).toBe(17);
    const low = { ...s0, bank: { ...s0.bank, ore: 1 } };
    expect(
      errorCode(low, { type: 'play_year_of_plenty', player: 0, resources: ['ore', 'ore'] }),
    ).toBe('BANK_EMPTY');
    expect(
      must(low, { type: 'play_year_of_plenty', player: 0, resources: ['ore', 'wood'] }).state.bank
        .ore,
    ).toBe(0);
    expect(errorCode(s0, { type: 'play_year_of_plenty', player: 0, resources: ['ore'] })).toBe(
      'INVALID_ACTION',
    );
  });

  it('monopoly: takes every card of that kind from all opponents', () => {
    let s = withDev(mainState(), 0, ['monopoly']);
    s = give(give(give(s, 1, { wood: 2, ore: 1 }), 2, { wood: 3 }), 0, { wood: 1 });
    const r = must(s, { type: 'play_monopoly', player: 0, resource: 'wood' });
    expect(r.state.players[0]?.hand.wood).toBe(6);
    expect(r.state.players[1]?.hand).toEqual(hand({ ore: 1 }));
    expect(r.events).toContainEqual({
      type: 'monopoly_taken',
      player: 0,
      resource: 'wood',
      amount: 5,
    });
    expect(errorCode(s, { type: 'play_monopoly', player: 0, resource: 'gold' })).toBe(
      'INVALID_ACTION',
    );
  });
});
