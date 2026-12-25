import { describe, expect, it } from 'vitest';
import {
  applyAction,
  checkInvariants,
  getLegalActions,
  guideCard,
  raiderStrength,
  victoryPoints,
  type Action,
  type GameState,
  type PlayerId,
} from '../../../src/engine';
import { X, knight, level, rollWhere, xpatch } from '../expansion/xhelpers';
import { errorCode, must } from '../helpers';
import { legalTypes, ofType, put, started, table } from './helpers';

const vertexOf = (s: GameState, p: PlayerId, kind: 'settlement' | 'city') =>
  s.vertices.findIndex((b) => b?.owner === p && b.kind === kind);
/** A road end of the player with nothing on it. */
const knightSpots = (s: GameState, p: PlayerId): number[] =>
  getLegalActions({ ...s, phase: 'main', current: p }, p).flatMap((a) =>
    a.type === 'build_knight' ? [a.vertex] : [],
  );
const withKnight = (s: GameState, p: PlayerId, lvl: 1 | 2 | 3 = 1, active = true): GameState =>
  knight(s, knightSpots(s, p)[0] as number, p, lvl, active);

describe('city development', () => {
  it('names the commodity price, cheaper by one with a scaffold', () => {
    let s = started({ seats: 3 }, 'expansion');
    const first = must(s, { type: 'improve', player: 0, track: 'council' });
    expect(ofType(first.events, 'payment_due')[0]?.cards).toEqual({ ingot: 1 });
    s = must(first.state, { type: 'play_boon', player: 0, card: 'scaffold' }).state;
    const second = must(s, { type: 'improve', player: 0, track: 'council' });
    expect(ofType(second.events, 'payment_due')[0]?.cards).toEqual({ ingot: 1 });
    const third = must(second.state, { type: 'improve', player: 0, track: 'council' });
    expect(ofType(third.events, 'payment_due')[0]?.cards).toEqual({ ingot: 3 });
    expect(X(third.state).improvements[0]).toEqual({ commerce: 0, council: 3, academy: 0 });
  });

  it('gives the capital at level 4 and moves it to the first at level 5', () => {
    let s = level(started({ seats: 2 }, 'expansion'), 0, 'commerce', 3);
    s = must(s, { type: 'improve', player: 0, track: 'commerce' }).state;
    expect(X(s).metropolis.commerce).toBe(vertexOf(s, 0, 'city'));
    expect(victoryPoints(s, 0)).toBe(5);
    s = { ...level(s, 1, 'commerce', 4), current: 1 };
    s = must(s, { type: 'improve', player: 1, track: 'commerce' }).state;
    expect(X(s).metropolis.commerce).toBe(vertexOf(s, 1, 'city'));
    expect([victoryPoints(s, 0), victoryPoints(s, 1)]).toEqual([3, 5]);
  });

  it('returns to the roll when a capital is placed between turns', () => {
    const base = level(started({ seats: 5 }, 'expansion'), 3, 'academy', 3);
    const far = base.vertices.findIndex((b, v) => b === null && v > 60);
    let s = must(put(base, 3, { cities: [far] }), { type: 'end_turn', player: 0 }).state;
    s = must(s, { type: 'improve', player: 3, track: 'academy' }).state;
    expect([s.phase, s.current]).toEqual(['exp_choice', 1]);
    expect(checkInvariants(s)).toEqual([]);
    s = must(s, { type: 'place_capital', player: 3, vertex: far }).state;
    expect([s.phase, s.current, X(s).metropolis.academy]).toEqual(['roll', 1, far]);
  });
});

describe('the event die', () => {
  it('names who draws at a gate, in turn order from the roller, and deals no card', () => {
    let s = level(started({ seats: 6 }, 'expansion'), 0, 'council', 5);
    s = { ...level(level(s, 4, 'council', 1), 5, 'council', 3), current: 4 };
    const r = rollWhere(
      s,
      (ev) =>
        ev.some((e) => e.type === 'omen_rolled' && e.face === 'council') &&
        ev.some((e) => e.type === 'dice_rolled' && e.dice[0] === 3 && e.dice[1] === 1),
    );
    expect(ofType(r.events, 'boon_due')).toEqual([
      { type: 'boon_due', player: 5, track: 'council' },
      { type: 'boon_due', player: 0, track: 'council' },
    ]);
    expect(r.state.phase).toBe('main');
    expect(checkInvariants(r.state)).toEqual([]);
  });

  it('raises the discard limit by 2 for each rampart, and locks the robber before a raid', () => {
    let s = started({ seats: 3 }, 'expansion');
    s = must(s, { type: 'build_rampart', player: 0, vertex: vertexOf(s, 0, 'city') }).state;
    const seven = (e: { type: string }) =>
      e.type === 'dice_rolled' && 'dice' in e && (e.dice as number[]).join() === '3,4';
    const quiet = rollWhere(s, (ev) => ev.some(seven));
    expect(ofType(quiet.events, 'discard_limits')[0]?.limits).toEqual([9, 7, 7]);
    expect(quiet.state.phase).toBe('main');
    const after = rollWhere(xpatch(s, { attacked: true }), (ev) => ev.some(seven));
    expect(after.state.phase).toBe('move_robber');
  });
});

describe('raiders', () => {
  const landing = (s: GameState) =>
    rollWhere(xpatch(s, { raiders: 6 }), (ev) => ev.some((e) => e.type === 'raiders_attack'));

  it('gives the strongest defender a medal and says the shares', () => {
    let s = started({ seats: 3 }, 'expansion'); // three cities: strength 3
    s = withKnight(withKnight(s, 0, 2), 1, 1);
    expect(raiderStrength(s)).toBe(3);
    const r = landing(s);
    expect(ofType(r.events, 'raiders_attack')[0]).toMatchObject({
      strength: 3,
      defense: 3,
      defended: true,
    });
    expect(ofType(r.events, 'raid_shares')[0]?.shares).toEqual([2, 1, 0]);
    expect(X(r.state).medals).toEqual([1, 0, 0]);
    expect(victoryPoints(r.state, 0)).toBe(victoryPoints(s, 0) + 1);
    expect(X(r.state).knights.every((k) => !k.active)).toBe(true);
  });

  it('lets tied defenders draw a card of any kind', () => {
    let s = started({ seats: 2 }, 'expansion');
    s = { ...withKnight(withKnight(s, 0), 1), current: 1 };
    const r = landing(s);
    expect(
      ofType(r.events, 'boon_due')
        .filter((e) => e.track === null)
        .map((e) => e.player),
    ).toEqual([1, 0]);
    expect(X(r.state).medals).toEqual([0, 0]);
  });

  it('takes a city from the weakest, who chooses when there are two', () => {
    let s = withKnight(started({ seats: 5 }, 'expansion'), 0);
    s = withKnight(withKnight(withKnight(s, 1), 2), 3);
    const single = landing(s);
    expect(ofType(single.events, 'city_pillaged').map((e) => e.player)).toEqual([4]);
    const far = s.vertices.findIndex((b, v) => b === null && v > 60);
    const two = landing(put(s, 4, { cities: [far] }));
    expect(two.state.phase).toBe('exp_choice');
    const chosen = must(two.state, { type: 'pillage_city', player: 4, vertex: far });
    expect(chosen.state.vertices[far]).toEqual({ owner: 4, kind: 'settlement' });
    expect(chosen.state.phase).not.toBe('exp_choice');
    expect(checkInvariants(chosen.state)).toEqual([]);
  });
});

describe('cards at a table', () => {
  const ready = (seats = 3) => xpatch(started({ seats }, 'expansion'), { attacked: true });

  it('guides a card with two picks step by step, in either order', () => {
    const s = ready();
    const first = guideCard(s, 0, 'star_chart', []);
    expect(first?.action).toBeNull();
    expect(first?.next?.kind).toBe('hex');
    const options = first?.next?.options as number[];
    const h1 = options[options.length - 1] as number;
    const second = guideCard(s, 0, 'star_chart', [h1]);
    const h2 = second?.next?.options[0] as number;
    expect(second?.next?.options).not.toContain(h1);
    const done = guideCard(s, 0, 'star_chart', [h1, h2]);
    expect(done?.next).toBeNull();
    const r = must(s, done?.action as Action);
    expect(r.state.board.hexes[h1]?.token).toBe(s.board.hexes[h2]?.token);
  });

  it('offers a second knight without asking for it', () => {
    let s = withKnight(ready(), 0);
    s = knight(
      s,
      s.vertices.findIndex((b, v) => b === null && v > 45),
      0,
    );
    const one = guideCard(s, 0, 'forge_master', [X(s).knights[0]?.vertex as number]);
    expect(one?.action).toMatchObject({ card: 'forge_master' });
    expect(one?.next?.options).toEqual([X(s).knights[1]?.vertex]);
  });

  it('covers every card: a map step, a text, or points', () => {
    const s = ready();
    expect(guideCard(s, 0, 'royal_charter', [])?.action).toEqual({
      type: 'add_points',
      player: 0,
      amount: 1,
    });
    expect(guideCard(s, 0, 'harvest_claim', [])?.action).toMatchObject({ type: 'play_by_hand' });
    expect(guideCard(s, 0, 'fate_weaver', [])).toBeNull(); // before the roll only
    expect(guideCard({ ...s, phase: 'roll' }, 0, 'fate_weaver', [6])?.next?.options).toHaveLength(
      6,
    );
    expect(guideCard(s, 0, 'monopoly', [])).toBeNull(); // not in cities and knights
    expect(guideCard(s, 1, 'caravan', [])).toBeNull(); // not their turn
    const base = started({ seats: 3 });
    expect(guideCard(base, 0, 'knight', [])?.action).toMatchObject({ type: 'play_knight' });
    expect(guideCard(base, 0, 'monopoly', [])?.action).toMatchObject({ card: 'monopoly' });
    expect(guideCard(base, 0, 'victory_point', [])?.action).toMatchObject({ type: 'add_points' });
    expect(guideCard(base, 0, 'caravan', [])).toBeNull();
    expect(guideCard(table({ seats: 2 }), 0, 'knight', [])).toBeNull(); // setup
  });

  it('works out what a card for the hands can count', () => {
    const s = ready();
    const mines = must(s, { type: 'add_points', player: 1, amount: 2 }).state;
    const feast = must(mines, { type: 'play_by_hand', player: 0, card: 'royal_feast' });
    expect(ofType(feast.events, 'card_by_hand')[0]?.players).toEqual([1]);
    expect(feast.state).toEqual(mines);
    const all = must(mines, { type: 'play_by_hand', player: 0, card: 'agitator' });
    expect(ofType(all.events, 'card_by_hand')[0]?.players).toEqual([1, 2]);
    expect(errorCode(s, { type: 'play_by_hand', player: 0, card: 'royal_feast' })).toBe(
      'EXPANSION_RULE',
    );
    expect(errorCode(s, { type: 'play_boon', player: 0, card: 'royal_feast' })).toBe(
      'EXPANSION_RULE',
    );
    expect(errorCode(s, { type: 'play_by_hand', player: 0, card: 'caravan' })).toBe(
      'INVALID_ACTION',
    );
  });

  it('offers no development card in cities and knights', () => {
    const s = ready();
    for (const phase of ['roll', 'main'] as const)
      for (const type of ['play_knight', 'play_road_building'])
        expect(legalTypes({ ...s, phase }, 0).has(type)).toBe(false);
  });

  it('allows one development card per turn, by hand or on the map', () => {
    const s = must(started({ seats: 2 }), { type: 'play_by_hand', player: 0, card: 'monopoly' });
    expect(guideCard(s.state, 0, 'knight', [])).toBeNull();
    expect(errorCode(s.state, { type: 'play_by_hand', player: 0, card: 'monopoly' })).toBe(
      'DEV_CARD_RULE',
    );
    expect(legalTypes(s.state, 0).has('play_road_building')).toBe(false);
  });

  it('tax collector names everyone to draw from; healers hall names its price', () => {
    const s = ready();
    const hex = getLegalActions(s, 0).flatMap((a) => {
      if (a.type !== 'play_boon' || a.card !== 'tax_collector') return [];
      const r = applyAction(s, a);
      return r.ok && ofType(r.events, 'rob_due').length > 0 ? [r] : [];
    })[0];
    expect(ofType(hex?.events ?? [], 'rob_due')[0]).toMatchObject({ player: 0, each: true });
    expect(hex?.state.phase).toBe('main');
    const home = vertexOf(s, 0, 'settlement');
    const r = must(s, { type: 'play_boon', player: 0, card: 'healers_hall', vertex: home });
    expect(ofType(r.events, 'payment_due')[0]?.cards).toEqual({ grain: 1, ore: 2 });
    expect(r.state.vertices[home]?.kind).toBe('city');
  });

  it('a surrendered knight and the caravan stay on the map', () => {
    let s = withKnight(ready(), 1, 2);
    s = must(s, guideCard(s, 0, 'turncoat', [1])?.action as Action).state;
    expect(s.phase).toBe('exp_choice');
    s = must(s, getLegalActions(s, 1)[0] as Action).state;
    expect(X(s).knights.filter((k) => k.owner === 1)).toEqual([]);
    // the card's player places one like it
    s = must(s, getLegalActions(s, 0)[0] as Action).state;
    expect(X(s).knights).toMatchObject([{ owner: 0, level: 2 }]);
    expect(s.phase).toBe('main');
    expect(checkInvariants(s)).toEqual([]);
    const hex = guideCard(s, 0, 'caravan', [])?.next?.options[0] as number;
    const before = victoryPoints(s, 0);
    s = must(s, guideCard(s, 0, 'caravan', [hex])?.action as Action).state;
    expect(victoryPoints(s, 0)).toBe(before + 1);
  });
});
