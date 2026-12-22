import { changePhase, fail, type StepResult } from '../core';
import { nextInt, rollDie } from '../rng';
import { TERRAIN_RESOURCE } from '../state';
import { topologyFor } from '../topology';
import {
  PLAYER_IDS,
  RESOURCES,
  type Action,
  type GameEvent,
  type GameState,
  type PlayerId,
  type Resource,
  type Terrain,
} from '../types';
import { resolveAttack } from './raiders';
import { goldOwed } from '../sea/hooks';
import { withSea } from '../sea/rules';
import {
  COMMODITIES,
  RAIDER_TRACK,
  TRACKS,
  type BoonTask,
  type Card,
  type Commodity,
  type OmenFace,
} from './types';
import { drawBoon, mustShed } from './deck';
import { X, bankCount, cardCount, handLimit, isCommodity, moveCard, withExp } from './util';

/** What a city yields on each terrain: resources plus at most one commodity (SPEC 11.1 rule 4). */
const CITY_YIELD: Record<Terrain, { res: Resource; resN: number; com: Commodity | null } | null> = {
  forest: { res: 'wood', resN: 1, com: 'scroll' },
  pasture: { res: 'wool', resN: 1, com: 'fabric' },
  mountains: { res: 'ore', resN: 1, com: 'ingot' },
  hills: { res: 'brick', resN: 2, com: null },
  fields: { res: 'grain', resN: 2, com: null },
  desert: null,
  sea: null,
  gold: null,
  unknown: null,
};

const CARDS: readonly Card[] = [...RESOURCES, ...COMMODITIES];

/** Pays every player what the hexes numbered `total` owe, applying the base shortage rule. */
function produce(
  state: GameState,
  total: number,
  events: GameEvent[],
): { state: GameState; income: boolean[] } {
  const owed = PLAYER_IDS.map(() => new Map<Card, number>());
  const add = (p: PlayerId, c: Card, n: number) =>
    (owed[p] as Map<Card, number>).set(c, ((owed[p] as Map<Card, number>).get(c) ?? 0) + n);
  state.board.hexes.forEach((hex, h) => {
    if (hex.token !== total || h === state.robber) return;
    const base = TERRAIN_RESOURCE[hex.terrain];
    if (base === null) return;
    for (const v of topologyFor(state.board).hexVertices[h] as readonly number[]) {
      const b = state.vertices[v];
      if (b === null || b === undefined) continue;
      if (b.kind === 'settlement') {
        add(b.owner, base, 1);
        continue;
      }
      const y = CITY_YIELD[hex.terrain];
      if (y === null) continue;
      add(b.owner, y.res, y.resN);
      if (y.com !== null) add(b.owner, y.com, 1);
    }
  });

  let next = state;
  const income = PLAYER_IDS.map(() => false);
  const pay = (c: Card, p: PlayerId, n: number): void => {
    next = moveCard(next, p, c, n);
    income[p] = true;
    events.push(
      isCommodity(c)
        ? { type: 'commodities_produced', player: p, commodity: c, amount: n }
        : { type: 'resources_produced', player: p, resource: c, amount: n },
    );
  };
  for (const c of CARDS) {
    const by = owed.map((m) => m.get(c) ?? 0);
    const sum = by.reduce((a, b) => a + b, 0);
    if (sum === 0) continue;
    const have = bankCount(next, c);
    if (have >= sum) {
      by.forEach((n, p) => n > 0 && pay(c, p as PlayerId, n));
      continue;
    }
    const claimants = by.flatMap((n, p) => (n > 0 ? [p] : []));
    if (claimants.length === 1 && have > 0) {
      pay(c, claimants[0] as PlayerId, have);
      if (!isCommodity(c))
        events.push({
          type: 'bank_partial_payout',
          resource: c,
          player: claimants[0] as PlayerId,
          amount: have,
        });
      continue;
    }
    events.push(
      isCommodity(c)
        ? { type: 'commodity_blocked', commodity: c, owed: sum }
        : { type: 'production_blocked', resource: c, owed: sum },
    );
  }
  return { state: next, income };
}

/** Where play goes after a 7's discards are done: the robber is locked until the first attack. */
export function afterSeven(s: GameState, events: GameEvent[]): GameState {
  return changePhase(s, X(s).attacked ? 'move_robber' : 'main', events);
}

/** Production, 7-handling and the academy bonus, once the event die is fully resolved. */
function finishRoll(s: GameState, events: GameEvent[]): GameState {
  const total = X(s).rollTotal;
  if (total === 7) {
    const owes = PLAYER_IDS.map((p) => {
      const n = cardCount(s, p);
      return n > handLimit(s, p) ? Math.floor(n / 2) : 0;
    });
    const next = withExp({ ...s, discardsOwed: owes, robberReturn: 'main' }, { resume: 'main' });
    return owes.some((n) => n > 0)
      ? changePhase(next, 'discard', events)
      : afterSeven(next, events);
  }
  const { state: produced, income } = produce(s, total, events);
  // academy level 3: a player who received nothing may take a resource of their choice
  const queue: PlayerId[] = [];
  const gold = produced.sea === undefined ? [] : goldOwed(produced, total);
  for (const p of gold) income[p] = true;
  for (let i = 0; i < PLAYER_IDS.length; i++) {
    const p = ((produced.current + i) % PLAYER_IDS.length) as PlayerId;
    if (!income[p] && (X(produced).improvements[p]?.academy ?? 0) >= 3) queue.push(p);
  }
  if (gold.length > 0 && RESOURCES.some((r) => produced.bank[r] > 0)) {
    // gold is picked first; any academy bonus waits behind it (the reducer opens the gold phase)
    const next = withSea(produced, { gold, academy: queue });
    return changePhase(withExp(next, { resume: 'main' }), 'main', events);
  }
  if (queue.length > 0 && RESOURCES.some((r) => produced.bank[r] > 0)) {
    const next = withExp(produced, { choice: { kind: 'academy', queue }, resume: 'main' });
    return changePhase(next, 'exp_choice', events);
  }
  return changePhase(withExp(produced, { resume: 'main' }), 'main', events);
}

/** Called when the last pending choice is resolved: carries on with the roll, or back to main. */
export function continueAfterChoice(s: GameState, events: GameEvent[]): GameState {
  return X(s).resume === 'production' ? finishRoll(s, events) : changePhase(s, 'main', events);
}

/** Rolls (or, after Fate Weaver, uses `fixed` number dice), then resolves the omen die first. */
export function rollExpansion(
  state: GameState,
  a: Extract<Action, { type: 'roll_dice' }>,
  fixed: readonly [number, number] | null = null,
): StepResult {
  if (state.phase !== 'roll') return fail('WRONG_PHASE', 'cannot roll now');
  if (a.player !== state.current) return fail('NOT_YOUR_TURN', 'not your turn');
  const [d1, r1] = fixed ? [fixed[0], state.rng] : rollDie(state.rng);
  const [d2, r2] = fixed ? [fixed[1], r1] : rollDie(r1);
  const [face, r3] = nextInt(r2, 6);
  const omen: OmenFace = face < 3 ? 'sail' : (TRACKS[face - 3] as OmenFace);
  const events: GameEvent[] = [
    { type: 'dice_rolled', player: a.player, dice: [d1, d2] },
    { type: 'omen_rolled', face: omen },
  ];
  let next = withExp(
    { ...state, rng: r3, lastRoll: [d1, d2] },
    {
      lastOmen: omen,
      rollTotal: d1 + d2,
      resume: 'production',
      choice: null,
    },
  );
  if (omen === 'sail') {
    const position = X(next).raiders + 1;
    next = withExp(next, { raiders: position });
    events.push({ type: 'raiders_advanced', position });
    if (position >= RAIDER_TRACK) next = resolveAttack(next, events);
  } else {
    const shed: BoonTask[] = [];
    for (let i = 0; i < PLAYER_IDS.length; i++) {
      const p = ((state.current + i) % PLAYER_IDS.length) as PlayerId;
      const level = X(next).improvements[p]?.[omen] ?? 0;
      // level L covers red die 1..L+1, drawn in turn order from the current player
      if (level < 1 || d1 > level + 1) continue;
      next = drawBoon(next, p, omen, events);
      if (mustShed(next, p)) shed.push({ player: p, task: 'discard' });
    }
    if (shed.length > 0) next = withExp(next, { choice: { kind: 'boon', queue: shed } });
  }
  if (X(next).choice !== null) return { state: changePhase(next, 'exp_choice', events), events };
  return { state: finishRoll(next, events), events };
}
