import { describe, expect, it } from 'vitest';
import {
  BOONS,
  applyAction,
  createGame,
  getLegalActions,
  parseAction,
  pillageable,
  redactEvent,
  resolveAttack,
  victoryPoints,
  viewFor,
  type Action,
  type GameEvent,
  type GameState,
  type PlayerId,
} from '../../../src/engine';
import type { BoonId } from '../../../src/engine/expansion/progressCards';
import { give } from '../helpers';
import {
  X,
  act,
  build,
  code,
  comm,
  dice,
  edgeBetween,
  hold,
  knight,
  level,
  omen,
  onTop,
  road,
  rollWhere,
  xmain,
  xpatch,
} from './xhelpers';

type Extra = Record<string, unknown>;
const play = (s: GameState, card: BoonId, extra: Extra = {}): GameState =>
  act(s, { type: 'play_boon', player: s.current, card, ...extra } as Action);
const playCode = (s: GameState, card: BoonId, extra: Extra = {}): string =>
  code(s, { type: 'play_boon', player: s.current, card, ...extra });
const types = (s: GameState, p: PlayerId): string[] =>
  getLegalActions(s, p).map((a) => (a.type === 'play_boon' ? `play:${a.card}` : a.type));
const e40 = edgeBetween(4, 0);

describe('progress decks and draws (SPEC 12.1)', () => {
  it('shuffles three 18-card decks; hands start empty; base games have none', () => {
    const s = createGame({ seed: 3, mode: 'expansion' });
    expect(Object.values(X(s).decks).map((d) => d.length)).toEqual([18, 18, 18]);
    expect(BOONS.reduce((n, b) => n + b.count, 0)).toBe(54);
    expect(X(s).boons).toEqual([[], [], [], []]);
    expect(createGame({ seed: 3 }).exp).toBeUndefined();
  });

  it('a VP card is revealed on draw, scores at once and never enters the hand', () => {
    const s = onTop(level(xmain(), 1, 'academy', 3), 'academy', 'great_codex');
    const before = victoryPoints(s, 1);
    const r = rollWhere(
      s,
      (e, a) => omen(e) === 'academy' && (a.lastRoll?.[0] ?? 9) <= 4 && dice(e) !== 7,
    );
    expect(X(r.state).boonVp[1]).toEqual(['great_codex']);
    expect(X(r.state).boons[1]).toEqual([]);
    expect(victoryPoints(r.state, 1)).toBe(before + 1);
    expect(r.events).toContainEqual({ type: 'boon_revealed', player: 1, card: 'great_codex' });
  });

  it('an off-turn 5th card must be discarded under its deck before play goes on', () => {
    let s = hold(level(xmain(), 1, 'council', 3), 1, ['rally', 'rally', 'envoy', 'envoy']);
    s = onTop(s, 'council', 'informant');
    const r = rollWhere(
      s,
      (e, a) => omen(e) === 'council' && (a.lastRoll?.[0] ?? 9) <= 4 && dice(e) !== 7,
    );
    expect(r.state.phase).toBe('exp_choice');
    expect(X(r.state).choice).toEqual({ kind: 'boon', queue: [{ player: 1, task: 'discard' }] });
    expect(getLegalActions(r.state, 1).map((a) => a.type)).toEqual([
      'discard_boon',
      'discard_boon',
      'discard_boon',
    ]);
    const n = act(r.state, { type: 'discard_boon', player: 1, card: 'informant' });
    expect(X(n).decks.council[0]).toBe('informant');
    expect(X(n).boons[1]).toHaveLength(4);
    expect(n.phase).toBe('main');
  });

  it('on your own turn a 5th card blocks end_turn until it is played or discarded', () => {
    const s = hold(xmain(), 0, ['rally', 'rally', 'envoy', 'envoy', 'informant']);
    expect(code(s, { type: 'end_turn', player: 0 })).toBe('EXPANSION_RULE');
    expect(types(s, 0)).not.toContain('end_turn');
    expect(types(s, 0)).toContain('discard_boon');
    const n = act(s, { type: 'discard_boon', player: 0, card: 'envoy' });
    expect(act(n, { type: 'end_turn', player: 0 }).current).toBe(1);
    // within the limit no discard is offered
    expect(code(n, { type: 'discard_boon', player: 0, card: 'envoy' })).toBe('WRONG_PHASE');
  });

  it('tied defenders each choose a deck to draw from; an empty deck cannot be chosen', () => {
    const base = build(build(xmain(), 4, 0, 'city'), 40, 1, 'city');
    const ev: GameEvent[] = [];
    let s = resolveAttack(knight(knight(base, 10, 0, 2, true), 11, 1, 2, true), ev);
    s = { ...xpatch(s, { resume: 'main' }), phase: 'exp_choice' };
    expect(getLegalActions(s, 0).map((a) => (a.type === 'draw_boon' ? a.track : ''))).toEqual([
      'commerce',
      'council',
      'academy',
    ]);
    const empty = xpatch(s, { decks: { ...X(s).decks, council: [] } });
    expect(code(empty, { type: 'draw_boon', player: 0, track: 'council' })).toBe('BANK_EMPTY');
    s = act(s, { type: 'draw_boon', player: 0, track: 'council' });
    s = act(s, { type: 'draw_boon', player: 1, track: 'academy' });
    expect([...(X(s).boons[0] ?? []), ...(X(s).boonVp[0] ?? [])]).toHaveLength(1);
    expect(X(s).decks.council).toHaveLength(17);
    expect(s.phase).toBe('main');
  });

  it('no deck left: a tie queues no draws', () => {
    const base = build(build(xmain(), 4, 0, 'city'), 40, 1, 'city');
    const dry = xpatch(base, { decks: { commerce: [], council: [], academy: [] } });
    const s = resolveAttack(knight(knight(dry, 10, 0, 2, true), 11, 1, 2, true), []);
    expect(X(s).choice).toBeNull();
  });
});

describe('playing progress cards: gate and parse', () => {
  it('needs the card, the right phase and expansion mode; the card goes under its deck', () => {
    const s = hold(xmain(), 0, ['scaffold']);
    expect(playCode(xmain(), 'scaffold')).toBe('EXPANSION_RULE');
    expect(playCode({ ...s, phase: 'roll' }, 'scaffold')).toBe('WRONG_PHASE');
    expect(code({ ...s, current: 1 }, { type: 'play_boon', player: 0, card: 'scaffold' })).toBe(
      'NOT_YOUR_TURN',
    );
    const base = { ...createGame({ seed: 1 }), phase: 'main' as const };
    expect(code(base, { type: 'play_boon', player: 0, card: 'scaffold' })).toBe('WRONG_PHASE');
    const n = play(s, 'scaffold');
    expect(X(n).boons[0]).toEqual([]);
    expect(X(n).decks.academy[0]).toBe('scaffold');
  });

  it('parse checks every card parameter; VP cards cannot be played', () => {
    const p = (x: Extra) => parseAction({ type: 'play_boon', player: 0, ...x });
    expect(p({ card: 'great_codex' }).ok).toBe(false);
    expect(p({ card: 'nonsense' }).ok).toBe(false);
    expect(p({ card: 'fate_weaver', dice: [0, 3] }).ok).toBe(false);
    expect(p({ card: 'fate_weaver', dice: [6, 3] }).ok).toBe(true);
    expect(p({ card: 'star_chart', hexes: [1] }).ok).toBe(false);
    expect(p({ card: 'forge_master', vertices: [1, 2, 3] }).ok).toBe(false);
    expect(p({ card: 'guild_claim', commodity: 'wood' }).ok).toBe(false);
    expect(p({ card: 'guild_claim', commodity: 'ingot' }).ok).toBe(true);
    expect(p({ card: 'trade_winds', kind: 'fabric' }).ok).toBe(true);
    expect(p({ card: 'trade_winds' }).ok).toBe(false);
    expect(p({ card: 'turncoat', target: 7 }).ok).toBe(false);
    expect(p({ card: 'envoy', edge: -1 }).ok).toBe(false);
    expect(p({ card: 'caravan', hex: 99 }).ok).toBe(false);
    expect(p({ card: 'healers_hall', vertex: 99 }).ok).toBe(false);
    expect(p({ card: 'harvest_claim', resource: 'gold' }).ok).toBe(false);
    expect(parseAction({ type: 'draw_boon', player: 0, track: 'x' }).ok).toBe(false);
    expect(parseAction({ type: 'take_boon', player: 0, card: 'rally' }).ok).toBe(true);
    expect(parseAction({ type: 'give_cards', player: 0, cards: {}, commodities: 3 }).ok).toBe(
      false,
    );
    expect(parseAction({ type: 'place_capital', player: 0, vertex: 54 }).ok).toBe(false);
  });
});

describe('academy cards', () => {
  it('fate_weaver: before rolling, sets both number dice; then the omen die resolves', () => {
    const s = { ...hold(xmain(), 0, ['fate_weaver']), phase: 'roll' as const };
    const plays = getLegalActions(s, 0).filter((a) => a.type === 'play_boon');
    expect(plays).toHaveLength(36);
    const n = play(s, 'fate_weaver', { dice: [2, 3] });
    expect(n.lastRoll).toEqual([2, 3]);
    expect(X(n).lastOmen).not.toBeNull();
    expect(types(hold(xmain(), 0, ['fate_weaver']), 0)).not.toContain('play:fate_weaver');
  });

  it('scaffold: the next improvement costs one commodity less (level 1 is free); one at a time', () => {
    let s = hold(build(xmain(), 4, 0, 'city'), 0, ['scaffold', 'scaffold']);
    s = play(s, 'scaffold');
    expect(playCode(s, 'scaffold')).toBe('EXPANSION_RULE');
    s = act(s, { type: 'improve', player: 0, track: 'academy' });
    expect(X(s).improvements[0]?.academy).toBe(1);
    expect(X(s).turnFx.discount).toBe(false);
  });

  it('mason_guild: a free rampart under one of your cities', () => {
    const s = hold(build(build(xmain(), 4, 0, 'city'), 40, 0), 0, ['mason_guild']);
    expect(X(play(s, 'mason_guild', { vertex: 4 })).ramparts).toEqual([4]);
    expect(playCode(s, 'mason_guild', { vertex: 40 })).toBe('EXPANSION_RULE');
    expect(types(hold(xmain(), 0, ['mason_guild']), 0)).not.toContain('play:mason_guild');
  });

  it('star_chart: swaps two number tokens, never 2, 12, 6 or 8', () => {
    const s = hold(xmain(), 0, ['star_chart']);
    const n = play(s, 'star_chart', { hexes: [0, 4] });
    expect([n.board.hexes[0]?.token, n.board.hexes[4]?.token]).toEqual([4, 9]);
    expect(playCode(s, 'star_chart', { hexes: [0, 8] })).toBe('EXPANSION_RULE'); // 2
    expect(playCode(s, 'star_chart', { hexes: [0, 2] })).toBe('EXPANSION_RULE'); // desert
    expect(playCode(s, 'star_chart', { hexes: [0, 1] })).toBe('EXPANSION_RULE'); // both 9
  });

  it('canal_works / deep_shaft: 2 per fields / mountains hex next to your buildings', () => {
    const s = hold(build(xmain(), 18, 0), 0, ['canal_works', 'deep_shaft']);
    expect(play(s, 'canal_works').players[0]?.hand.grain).toBe(2);
    expect(playCode(s, 'deep_shaft')).toBe('EXPANSION_RULE'); // no mountains next to 18
    const m = hold(build(xmain(), 10, 0), 0, ['deep_shaft']);
    expect(play(m, 'deep_shaft').players[0]?.hand.ore).toBe(2);
  });

  it('healers_hall: settlement to city for 2 ore + 1 grain', () => {
    const s = hold(give(build(xmain(), 4, 0), 0, { ore: 2, grain: 1 }), 0, ['healers_hall']);
    const n = play(s, 'healers_hall', { vertex: 4 });
    expect(n.vertices[4]).toEqual({ owner: 0, kind: 'city' });
    expect(n.players[0]?.hand.ore).toBe(0);
    expect(n.players[0]?.piecesLeft.city).toBe(3);
    expect(
      playCode(hold(build(xmain(), 4, 0), 0, ['healers_hall']), 'healers_hall', { vertex: 4 }),
    ).toBe('CANNOT_AFFORD');
    expect(playCode(s, 'healers_hall', { vertex: 40 })).toBe('EXPANSION_RULE');
  });

  it('paved_way: two free roads; needs somewhere to build', () => {
    let s = hold(road(build(xmain(), 4, 0), 0, e40), 0, ['paved_way']);
    s = play(s, 'paved_way');
    expect([s.phase, s.freeRoads]).toEqual(['road_building', 2]);
    for (let i = 0; i < 2; i++) s = act(s, getLegalActions(s, 0)[0] as Action);
    expect(s.phase).toBe('main');
    expect(s.players[0]?.hand).toEqual({ wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 });
    expect(playCode(hold(xmain(), 0, ['paved_way']), 'paved_way')).toBe('EXPANSION_RULE');
  });

  it('forge_master: promotes up to two knights free, within the level limits', () => {
    let s = hold(knight(knight(xmain(), 4, 0), 8, 0), 0, ['forge_master']);
    const n = play(s, 'forge_master', { vertices: [4, 8] });
    expect(X(n).knights.map((k) => k.level)).toEqual([2, 2]);
    // already holding one level-2 knight: only one more may be promoted to 2
    s = hold(knight(knight(knight(xmain(), 4, 0), 8, 0), 12, 0, 2), 0, ['forge_master']);
    expect(playCode(s, 'forge_master', { vertices: [4, 8] })).toBe('EXPANSION_RULE');
    expect(X(play(s, 'forge_master', { vertices: [4] })).knights[0]?.level).toBe(2);
    // level 3 still needs council level 3
    expect(playCode(s, 'forge_master', { vertices: [12] })).toBe('EXPANSION_RULE');
    expect(types(hold(xmain(), 0, ['forge_master']), 0)).not.toContain('play:forge_master');
  });
});

describe('commerce cards', () => {
  it('dock_levy: opponents with commodities get 1 resource and give 1 commodity of their choice', () => {
    let s = hold(give(xmain(), 0, { wool: 2 }), 0, ['dock_levy']);
    s = comm(comm(s, 1, { fabric: 1 }), 3, { ingot: 2 });
    s = xpatch(s, { commodityBank: { fabric: 11, ingot: 10, scroll: 12 } });
    // the card's player picks the resource for each opponent separately
    s = play(s, 'dock_levy', { offers: ['wool', 'wool', 'wool'] });
    expect(X(s).choice).toMatchObject({ kind: 'give', to: 0 });
    expect([s.players[1]?.hand.wool, s.players[3]?.hand.wool]).toEqual([1, 1]);
    expect(getLegalActions(s, 1)).toHaveLength(1);
    s = act(s, getLegalActions(s, 1)[0] as Action);
    s = act(s, getLegalActions(s, 3)[0] as Action);
    expect(X(s).commodities[0]).toEqual({ fabric: 1, ingot: 1, scroll: 0 });
    expect(s.phase).toBe('main');
    // no commodities anywhere: the card is spent and nothing moves (hands are hidden)
    const dry = play(hold(give(xmain(), 0, { wool: 2 }), 0, ['dock_levy']), 'dock_levy', {
      offers: ['wool', 'wool', 'wool'],
    });
    expect([dry.players[0]?.hand.wool, X(dry).boons[0], dry.phase]).toEqual([2, [], 'main']);
    // you must hold the resource you offer
    expect(
      playCode(hold(xmain(), 0, ['dock_levy']), 'dock_levy', { offers: ['wool', 'wool', 'wool'] }),
    ).toBe('CANNOT_AFFORD');
  });

  it('dock_levy: a different resource per opponent; trade_winds covers the chosen card', () => {
    let s = hold(give(xmain(), 0, { wool: 1, ore: 1 }), 0, ['dock_levy']);
    s = comm(comm(s, 1, { fabric: 1 }), 2, { ingot: 1 });
    s = xpatch(s, { commodityBank: { fabric: 11, ingot: 11, scroll: 12 } });
    s = play(s, 'dock_levy', { offers: ['wool', 'ore', 'wool'] });
    expect([s.players[1]?.hand.wool, s.players[2]?.hand.ore]).toEqual([1, 1]);
    const w = play(hold(xmain(), 0, ['trade_winds']), 'trade_winds', { kind: 'ore' });
    expect(X(w).turnFx.winds).toEqual(['ore']);
  });

  it('grand_broker: look at a leader’s hand and take 2; only the chooser sees it', () => {
    let s = hold(build(xmain(), 4, 0), 0, ['grand_broker']);
    s = give(build(s, 40, 1, 'city'), 1, { wool: 1, ore: 1 });
    s = comm(s, 1, { fabric: 1 });
    s = play(s, 'grand_broker', { target: 1 });
    expect(viewFor(s, 0).peek).toEqual({
      hand: { wood: 0, brick: 0, wool: 1, grain: 0, ore: 1 },
      commodities: { fabric: 1, ingot: 0, scroll: 0 },
    });
    expect(viewFor(s, 2).peek).toBeUndefined();
    expect(getLegalActions(s, 0)).toHaveLength(3);
    s = act(s, {
      type: 'take_cards',
      player: 0,
      cards: { wood: 0, brick: 0, wool: 1, grain: 0, ore: 0 },
      commodities: { fabric: 1, ingot: 0, scroll: 0 },
    });
    expect(s.players[0]?.hand.wool).toBe(1);
    expect(X(s).commodities[0]?.fabric).toBe(1);
    expect(s.phase).toBe('main');
    const even = hold(build(build(xmain(), 4, 0), 40, 1), 0, ['grand_broker']);
    expect(playCode(give(even, 1, { wool: 1 }), 'grand_broker', { target: 1 })).toBe('BAD_VICTIM');
    const broke = hold(build(build(xmain(), 4, 0), 40, 1, 'city'), 0, ['grand_broker']);
    expect(playCode(broke, 'grand_broker', { target: 1 })).toBe('BAD_VICTIM');
  });

  it('caravan: 2:1 for its hex, 1 VP while held, taken over by the next caravan', () => {
    let s = hold(give(build(xmain(), 4, 0), 0, { wool: 2 }), 0, ['caravan']);
    const vp = victoryPoints(s, 0);
    s = play(s, 'caravan', { hex: 0 });
    expect(victoryPoints(s, 0)).toBe(vp + 1);
    s = act(s, { type: 'bank_trade', player: 0, give: 'wool', receive: 'ore' });
    expect(s.players[0]?.hand.ore).toBe(1);
    s = { ...hold(build(s, 40, 1), 1, ['caravan']), current: 1 };
    s = play(s, 'caravan', { hex: 13 });
    expect(X(s).caravan).toEqual({ owner: 1, hex: 13 });
    expect(victoryPoints(s, 0)).toBe(vp);
    const d = hold(build(xmain(), 10, 0), 0, ['caravan']);
    expect(playCode(d, 'caravan', { hex: 2 })).toBe('EXPANSION_RULE'); // desert
    expect(playCode(d, 'caravan', { hex: 17 })).toBe('EXPANSION_RULE'); // not next to you
  });

  it('trade_winds: one chosen card trades 2:1 for the rest of the turn; a second picks another', () => {
    let s = hold(comm(give(xmain(), 0, { wool: 2 }), 0, { fabric: 2 }), 0, [
      'trade_winds',
      'trade_winds',
    ]);
    s = play(s, 'trade_winds', { kind: 'wool' });
    expect(playCode(s, 'trade_winds', { kind: 'wool' })).toBe('EXPANSION_RULE');
    s = play(s, 'trade_winds', { kind: 'fabric' });
    s = act(s, { type: 'bank_trade', player: 0, give: 'wool', receive: 'ore' });
    s = act(s, { type: 'exchange', player: 0, give: 'fabric', receive: 'grain' });
    expect([s.players[0]?.hand.ore, s.players[0]?.hand.grain]).toEqual([1, 1]);
    expect(X(act(s, { type: 'end_turn', player: 0 })).turnFx).toEqual({
      discount: false,
      winds: [],
    });
  });

  it('harvest_claim / guild_claim: up to 2 of a resource, 1 of a commodity, from each opponent', () => {
    let s = hold(give(give(xmain(), 1, { grain: 3 }), 2, { grain: 1 }), 0, [
      'harvest_claim',
      'guild_claim',
    ]);
    s = comm(s, 1, { scroll: 2 });
    s = play(s, 'harvest_claim', { resource: 'grain' });
    expect([s.players[0]?.hand.grain, s.players[1]?.hand.grain, s.players[2]?.hand.grain]).toEqual([
      3, 1, 0,
    ]);
    s = play(s, 'guild_claim', { commodity: 'scroll' });
    expect(X(s).commodities[0]?.scroll).toBe(1);
    const none = hold(xmain(), 0, ['harvest_claim', 'guild_claim']);
    // nobody holds it: still playable (hands are hidden), nothing moves
    const spent = play(play(none, 'harvest_claim', { resource: 'ore' }), 'guild_claim', {
      commodity: 'ingot',
    });
    expect([spent.players[0]?.hand.ore, X(spent).commodities[0]?.ingot, X(spent).boons[0]]).toEqual(
      [0, 0, []],
    );
  });
});

describe('council cards', () => {
  it('tax_collector: moves the robber and takes a random card from each player there', () => {
    let s = hold(build(build(xmain(), 0, 1), 8, 2), 0, ['tax_collector']);
    s = give(give(s, 1, { wool: 1 }), 2, { ore: 1 });
    expect(playCode(s, 'tax_collector', { hex: 0 })).toBe('EXPANSION_RULE'); // robber still locked
    s = play(xpatch(s, { attacked: true }), 'tax_collector', { hex: 0 });
    expect(s.robber).toBe(0);
    expect(s.players[0]?.hand).toMatchObject({ wool: 1, ore: 1 });
    expect(s.phase).toBe('main');
    expect(playCode(s, 'tax_collector', { hex: 0 })).toBe('EXPANSION_RULE'); // card is gone
  });

  it('turncoat: the victim gives up a knight of their choice; you place one like it', () => {
    let s = hold(road(xmain(), 0, e40), 0, ['turncoat']);
    s = knight(knight(s, 8, 1, 2, true), 12, 1);
    s = play(s, 'turncoat', { target: 1 });
    expect(getLegalActions(s, 1).map((a) => a.type)).toEqual([
      'surrender_knight',
      'surrender_knight',
    ]);
    s = act(s, { type: 'surrender_knight', player: 1, vertex: 8 });
    expect(X(s).choice).toMatchObject({ kind: 'relocate', owner: 0, options: [0, 4] });
    s = act(s, { type: 'relocate_knight', player: 0, vertex: 4 });
    expect(X(s).knights.find((k) => k.vertex === 4)).toMatchObject({
      owner: 0,
      level: 2,
      active: true,
    });
    expect(s.phase).toBe('main');
    expect(playCode(hold(xmain(), 0, ['turncoat']), 'turncoat', { target: 1 })).toBe('BAD_VICTIM');
  });

  it('turncoat: with nowhere to place, the knight is only removed', () => {
    let s = knight(hold(xmain(), 0, ['turncoat']), 8, 1);
    s = play(s, 'turncoat', { target: 1 });
    s = act(s, { type: 'surrender_knight', player: 1, vertex: 8 });
    expect([X(s).knights, s.phase]).toEqual([[], 'main']);
  });

  it('envoy: removes an open road; your own may be rebuilt for free', () => {
    const s = hold(road(xmain(), 1, e40), 0, ['envoy']);
    const n = play(s, 'envoy', { edge: e40 });
    expect(n.edges[e40]).toBeNull();
    expect(n.players[1]?.piecesLeft.road).toBe(15);
    const closed = hold(road(build(build(xmain(), 4, 1), 0, 1), 1, e40), 0, ['envoy']);
    expect(playCode(closed, 'envoy', { edge: e40 })).toBe('EXPANSION_RULE');
    const own = play(hold(road(build(xmain(), 4, 0), 0, e40), 0, ['envoy']), 'envoy', {
      edge: e40,
    });
    expect([own.phase, own.freeRoads]).toEqual(['road_building', 1]);
    expect(types(hold(xmain(), 0, ['envoy']), 0)).not.toContain('play:envoy');
  });

  it('palace_plot: displaces an opponent knight next to your road, no knight needed', () => {
    const s = hold(knight(road(xmain(), 0, e40), 4, 1, 3, true), 0, ['palace_plot']);
    const n = play(s, 'palace_plot', { vertex: 4 });
    expect(X(n).knights).toEqual([]);
    const far = hold(knight(road(xmain(), 0, e40), 40, 1), 0, ['palace_plot']);
    expect(playCode(far, 'palace_plot', { vertex: 40 })).toBe('NOT_CONNECTED');
    const mine = hold(knight(road(xmain(), 0, e40), 4, 0), 0, ['palace_plot']);
    expect(playCode(mine, 'palace_plot', { vertex: 4 })).toBe('EXPANSION_RULE');
  });

  it('agitator: everyone with at least your points discards half, then play returns to main', () => {
    let s = hold(build(build(build(xmain(), 4, 0), 40, 1, 'city'), 18, 2), 0, ['agitator']);
    s = xpatch(give(give(s, 1, { wool: 5 }), 2, { ore: 1 }), { attacked: true });
    s = play(s, 'agitator');
    expect(X(s).choice).toEqual({
      kind: 'give',
      to: null,
      queue: [{ player: 1, count: 2, commodityOnly: false }],
    });
    s = act(s, getLegalActions(s, 1)[0] as Action);
    expect(s.players[1]?.hand.wool).toBe(3);
    expect(s.phase).toBe('main'); // not move_robber
    expect(playCode(hold(xmain(), 0, ['agitator']), 'agitator')).toBe('EXPANSION_RULE');
  });

  it('informant: look at a player’s progress cards and take one (VP cards are never there)', () => {
    let s = hold(hold(xmain(), 0, ['informant']), 1, ['rally', 'caravan']);
    s = xpatch(s, { boonVp: [[], ['royal_charter'], [], []] });
    s = play(s, 'informant', { target: 1 });
    expect(viewFor(s, 0).peek).toEqual({ boons: ['rally', 'caravan'] }); // no resource hand
    expect(getLegalActions(s, 0).map((a) => (a.type === 'take_boon' ? a.card : ''))).toEqual([
      'rally',
      'caravan',
    ]);
    s = act(s, { type: 'take_boon', player: 0, card: 'rally' });
    expect([X(s).boons[0], X(s).boons[1], X(s).boonVp[1]]).toEqual([
      ['rally'],
      ['caravan'],
      ['royal_charter'],
    ]);
    expect(playCode(hold(xmain(), 0, ['informant']), 'informant', { target: 2 })).toBe(
      'BAD_VICTIM',
    );
  });

  it('rally: activates all your knights free; they cannot act this turn', () => {
    const s = hold(knight(knight(xmain(), 4, 0), 8, 0), 0, ['rally']);
    const n = play(s, 'rally');
    expect(X(n).knights.every((k) => k.active && k.locked)).toBe(true);
    expect(playCode(hold(knight(xmain(), 4, 0, 1, true), 0, ['rally']), 'rally')).toBe(
      'EXPANSION_RULE',
    );
  });

  it('royal_feast: each player ahead of you gives 2 cards of their choice', () => {
    let s = hold(build(xmain(), 4, 0), 0, ['royal_feast']);
    s = give(build(s, 40, 1, 'city'), 1, { brick: 3 });
    s = play(s, 'royal_feast');
    s = act(s, getLegalActions(s, 1)[0] as Action);
    expect([s.players[0]?.hand.brick, s.phase]).toEqual([2, 'main']);
    expect(playCode(hold(xmain(), 0, ['royal_feast']), 'royal_feast')).toBe('EXPANSION_RULE');
  });
});

describe('capitals (metropolises) and levels 4-5 (SPEC 12.3)', () => {
  const twoCities = (p: PlayerId, a: number, b: number) =>
    build(build(xmain(), a, p, 'city'), b, p, 'city');

  it('first to level 4 picks a city for the capital: +2 VP and safe from the raiders', () => {
    let s = comm(level(twoCities(0, 4, 40), 0, 'commerce', 3), 0, { fabric: 4 });
    const vp = victoryPoints(s, 0);
    s = act(s, { type: 'improve', player: 0, track: 'commerce' });
    expect(X(s).choice).toEqual({ kind: 'capital', owner: 0, track: 'commerce', options: [4, 40] });
    const legal = getLegalActions(s, 0);
    expect(legal.map((a) => (a.type === 'place_capital' ? a.vertex : -1))).toEqual([4, 40]);
    for (const a of legal) expect(applyAction(s, a).ok).toBe(true);
    s = act(s, { type: 'place_capital', player: 0, vertex: 40 });
    expect(X(s).metropolis.commerce).toBe(40);
    expect(victoryPoints(s, 0)).toBe(vp + 2);
    expect(pillageable(s, 0)).toEqual([4]);
    expect(s.phase).toBe('main');
  });

  it('a single free city takes the capital at once', () => {
    let s = comm(level(build(xmain(), 4, 0, 'city'), 0, 'council', 3), 0, { ingot: 4 });
    s = act(s, { type: 'improve', player: 0, track: 'council' });
    expect(X(s).metropolis.council).toBe(4);
  });

  it('levels 4-5 need a city that could hold the capital', () => {
    let s = comm(level(build(xmain(), 4, 0, 'city'), 0, 'commerce', 3), 0, { fabric: 4 });
    s = xpatch(s, { metropolis: { commerce: null, council: 4, academy: null } });
    s = level(s, 0, 'council', 4);
    expect(code(s, { type: 'improve', player: 0, track: 'commerce' })).toBe('EXPANSION_RULE');
    // holding this track's capital is enough for level 5
    const own = comm(
      level(
        xpatch(build(xmain(), 4, 0, 'city'), {
          metropolis: { commerce: 4, council: null, academy: null },
        }),
        0,
        'commerce',
        4,
      ),
      0,
      { fabric: 5 },
    );
    expect(
      X(act(own, { type: 'improve', player: 0, track: 'commerce' })).improvements[0]?.commerce,
    ).toBe(5);
  });

  it('first to level 5 takes it from a level-4 holder, never from a level-5 holder', () => {
    const held = (lv: number) =>
      comm(
        level(
          level(
            xpatch(build(build(xmain(1, 1), 4, 0, 'city'), 40, 1, 'city'), {
              metropolis: { commerce: 4, council: null, academy: null },
            }),
            0,
            'commerce',
            lv,
          ),
          1,
          'commerce',
          4,
        ),
        1,
        { fabric: 5 },
      );
    const took = act(held(4), { type: 'improve', player: 1, track: 'commerce' });
    expect(X(took).metropolis.commerce).toBe(40);
    const kept = act(held(5), { type: 'improve', player: 1, track: 'commerce' });
    expect(X(kept).metropolis.commerce).toBe(4);
    // reaching only level 4 while someone holds it changes nothing
    const four = comm(
      level(
        xpatch(build(build(xmain(1, 1), 4, 0, 'city'), 40, 1, 'city'), {
          metropolis: { commerce: 4, council: null, academy: null },
        }),
        0,
        'commerce',
        4,
      ),
      1,
      { fabric: 4 },
    );
    expect(
      X(act(level(four, 1, 'commerce', 3), { type: 'improve', player: 1, track: 'commerce' }))
        .metropolis.commerce,
    ).toBe(4);
  });
});

describe('views, events and VP', () => {
  it('hides deck order and other hands; shows counts and your own cards', () => {
    const s = hold(hold(xmain(), 0, ['rally']), 1, ['envoy', 'caravan']);
    const v = viewFor(s, 0);
    expect(v.myBoons).toEqual(['rally']);
    expect(v.exp?.boonCounts).toEqual([1, 2, 0, 0]);
    expect(v.exp?.deckCounts).toEqual({ commerce: 17, council: 16, academy: 18 });
    expect(JSON.stringify(v)).not.toContain('envoy');
    expect('decks' in (v.exp ?? {})).toBe(false);
  });

  it('redacts drawn, discarded and taken cards for players not involved', () => {
    const drawn: GameEvent = { type: 'boon_drawn', player: 1, track: 'council', card: 'envoy' };
    expect(redactEvent(drawn, 1)).toEqual(drawn);
    expect(redactEvent(drawn, 0)).toMatchObject({ card: null });
    const taken: GameEvent = { type: 'boon_taken', thief: 0, victim: 1, card: 'rally' };
    expect(redactEvent(taken, 1)).toEqual(taken);
    expect(redactEvent(taken, 2)).toMatchObject({ card: null });
    const gone: GameEvent = { type: 'boon_discarded', player: 2, card: 'rally' };
    expect(redactEvent(gone, 3)).toMatchObject({ card: null });
  });

  it('counts medals, revealed VP cards, the caravan and capitals', () => {
    let s = build(build(xmain(), 4, 0, 'city'), 40, 0);
    s = xpatch(s, {
      medals: [1, 0, 0, 0],
      boonVp: [['great_codex', 'royal_charter'], [], [], []],
      caravan: { owner: 0, hex: 0 },
      metropolis: { commerce: 4, council: null, academy: null },
    });
    expect(victoryPoints(s, 0)).toBe(2 + 1 + 1 + 2 + 1 + 2);
    expect(applyAction(s, { type: 'end_turn', player: 0 }).ok).toBe(true);
  });
});
