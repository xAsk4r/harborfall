// Expansion situations for the QA screenshots: found by playing real seeded bot games with the
// engine and stopping where the human (seat 0) decides. Small patches only set up a moment
// (a card in hand, the ship one step from landing); the rules still decide everything after.
import { createBot, createBotRng, decideSync, nextActor } from '../src/bots';
import {
  BOONS,
  applyAction,
  contributions,
  createGame,
  getLegalActions,
  raiderStrength,
  viewFor,
  type Action,
  type BoonId,
  type GameEvent,
  type GameState,
  type OmenFace,
} from '../src/engine';
import { unhurried } from './stage';

type Mut<T> = { -readonly [K in keyof T]: Mut<T[K]> };
const clone = (s: GameState): Mut<GameState> => JSON.parse(JSON.stringify(s)) as Mut<GameState>;

/** Plays a Normal-bot expansion game and returns the first state where `pred` holds for seat 0. */
export function scan(
  seed: number,
  pred: (s: GameState, legal: readonly Action[]) => boolean,
  maxSteps = 8000,
): GameState | null {
  return unhurried(() => scanFrom(seed, pred, maxSteps));
}
function scanFrom(
  seed: number,
  pred: (s: GameState, legal: readonly Action[]) => boolean,
  maxSteps: number,
): GameState | null {
  let s = createGame({ seed, mode: 'expansion' });
  const bots = [0, 1, 2, 3].map(() => createBot('normal'));
  const rngs = [0, 1, 2, 3].map((p) => createBotRng(seed * 7 + p));
  for (let i = 0; i < maxSteps && s.phase !== 'game_over'; i++) {
    const a = nextActor(s);
    const legal = getLegalActions(s, a);
    if (legal.length === 0) return null;
    if (a === 0 && pred(s, legal)) return s;
    const d = decideSync(bots[a] as never, viewFor(s, a), legal, rngs[a] as never);
    const r = applyAction(s, d.action);
    if (!r.ok) throw new Error(r.error.message);
    s = r.state;
  }
  return null;
}

/** Seat 0 about to roll, some turns in. */
export const rollAt = (seed: number, turn: number): GameState | null =>
  scan(seed, (s) => s.phase === 'roll' && s.turnNumber >= turn);

/** Tries RNG values until rolling gives the event-die `face` and no 7 (no robber detour). */
export function withOmen(
  s: GameState,
  face: OmenFace,
  patch?: (m: Mut<GameState>) => void,
  want: (events: readonly GameEvent[]) => boolean = () => true,
) {
  const base = clone(s);
  patch?.(base);
  for (let i = 0; i < 50_000; i++) {
    const cand = { ...(base as GameState), rng: (base.rng + i) >>> 0 };
    const r = applyAction(cand, { type: 'roll_dice', player: 0 });
    if (!r.ok) continue;
    const omen = r.events.find((e) => e.type === 'omen_rolled');
    const sum = (r.state.lastRoll?.[0] ?? 0) + (r.state.lastRoll?.[1] ?? 0);
    if (omen?.type === 'omen_rolled' && omen.face === face && sum !== 7 && want(r.events))
      return cand;
  }
  throw new Error(`no roll with ${face}`);
}

/** The ship one step from landing; all knights awake (defended) or asleep (lost). */
export function raidRoll(s: GameState, defended: boolean): GameState {
  return withOmen(s, 'sail', (m) => {
    const x = m.exp as Mut<NonNullable<GameState['exp']>>;
    x.raiders = 6;
    for (const k of x.knights) k.active = defended;
  });
}

/** True when waking every knight holds the raiders off, and sleeping knights would not. */
export function raidReady(s: GameState): boolean {
  const all = clone(s);
  for (const k of (all.exp as Mut<NonNullable<GameState['exp']>>).knights) k.active = true;
  const def = contributions(all as GameState).reduce((a, b) => a + b, 0);
  return raiderStrength(s) > 0 && def >= raiderStrength(s);
}

/** Moves cards from the decks into seat 0's progress hand (keeps the card totals intact). */
export function giveBoons(s: GameState, cards: readonly BoonId[]): GameState {
  const m = clone(s);
  const x = m.exp as Mut<NonNullable<GameState['exp']>>;
  for (const c of cards) {
    for (const d of Object.values(x.decks)) {
      const i = d.indexOf(c);
      if (i < 0) continue;
      d.splice(i, 1);
      (x.boons[0] as BoonId[]).push(c);
      break;
    }
  }
  return m as GameState;
}

/** Seat 0's legal move that displaces an opponent's knight, if any. */
export const displacing = (s: GameState, legal: readonly Action[]) =>
  legal.find(
    (a) =>
      a.type === 'move_knight' &&
      (s.exp?.knights ?? []).some((k) => k.vertex === a.to && k.owner !== 0),
  ) ?? null;

/** Seat 0's improvement that takes a capital away from another player, if any. */
export function capitalTaking(s: GameState, legal: readonly Action[]): Action | null {
  for (const a of legal) {
    if (a.type !== 'improve') continue;
    const held = s.exp?.metropolis[a.track];
    if (held === null || held === undefined || s.vertices[held]?.owner === 0) continue;
    const r = applyAction(s, a);
    if (r.ok && r.events.some((e) => e.type === 'capital_claimed')) return a;
  }
  return null;
}

/** Seat 0 in its main phase (no trade open), some turns in. */
export const mainAt = (seed: number, turn: number): GameState | null =>
  scan(seed, (s) => s.phase === 'main' && s.current === 0 && !s.trade && s.turnNumber >= turn);

/** Playable (non victory-point) progress cards still in the decks, for staging a hand. */
export function deckCards(s: GameState, n: number): BoonId[] {
  const inDecks = new Set(Object.values(s.exp?.decks ?? {}).flat());
  return BOONS.filter((b) => b.vp !== 1 && inDecks.has(b.id))
    .map((b) => b.id)
    .slice(0, n);
}

/**
 * Another player holds the council capital at level 4; the human is at 4 with the 5 ingots the
 * fifth level costs, so improving takes the capital away (metropolis transfer).
 */
export function capitalDuel(s: GameState): GameState | null {
  const m = clone(s);
  const x = m.exp as Mut<NonNullable<GameState['exp']>>;
  const cityOf = (p: number) =>
    m.vertices.findIndex((b) => b !== null && b.owner === p && b.kind === 'city');
  const mine = cityOf(0);
  const holder = [1, 2, 3].find((p) => cityOf(p) >= 0);
  if (mine < 0 || holder === undefined) return null;
  x.metropolis.council = cityOf(holder);
  (x.improvements[holder] as Mut<Record<string, number>>).council = 4;
  (x.improvements[0] as Mut<Record<string, number>>).council = 4;
  const need = 5 - (x.commodities[0]?.ingot ?? 0);
  (x.commodities[0] as Mut<Record<string, number>>).ingot = 5;
  x.commodityBank.ingot = Math.max(0, x.commodityBank.ingot - need);
  const out = m as GameState;
  return capitalTaking(out, getLegalActions(out, 0)) ? out : null;
}
