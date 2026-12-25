/**
 * Corrections: the map is made to match what the players say happened. Reach, price and turn order
 * are not asked. What hangs on a piece is repaired, and only a map no table could show is refused.
 */
import {
  LARGEST_ARMY_MIN,
  LONGEST_ROAD_MIN,
  longestRoadLength,
  updateLongestRoad,
} from '../awards';
import { anyFreeSpot } from '../build';
import { changePhase, fail, turnPhase, vertexFreeForSettlement, type StepResult } from '../core';
import { choiceActor } from '../expansion/choices';
import { continueAfterChoice } from '../expansion/dice';
import { freeCities } from '../expansion/improvements';
import { relocationOptions } from '../expansion/knights';
import { pillageable } from '../expansion/raiders';
import {
  CAPITAL_LEVEL,
  MAX_IMPROVEMENT,
  RAIDER_TRACK,
  TRACKS,
  type Choice,
  type KnightLevel,
  type Track,
} from '../expansion/types';
import { X, knightAt, knightSpots, knightsOf, withExp } from '../expansion/util';
import { checkInvariants } from '../invariants';
import { getLegalActions } from '../legal';
import { islandBonus } from '../sea/hooks';
import { islandOf, shipsLeft, withSea } from '../sea/rules';
import { TERRAIN_RESOURCE, seatsOf, setAt } from '../state';
import type { Action, ErrorCode, GameEvent, GameState, PlayerId } from '../types';
import { MAX_COUNT, type Fix } from './types';

type Of<T extends Fix['what']> = Extract<Fix, { what: T }>;
type Changed = GameState | { readonly refuse: ErrorCode; readonly why: string };

const no = (why: string, refuse: ErrorCode = 'BAD_CHOICE'): Changed => ({ refuse, why });
const notHere = (): Changed => no('that is not part of this game');

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;
const within = (x: unknown, min: number, max: number): x is number =>
  typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max;

/** Validates an untrusted fix for a board of this size, or returns what is wrong with it. */
export function parseFix(
  raw: unknown,
  size: { readonly vertex: number; readonly edge: number; readonly hex: number },
): Fix | string {
  if (!isRecord(raw)) return 'fix must be an object';
  const { edge, vertex, hex, on, kind, level, active, track, token, count, step, award } = raw;
  const isVertex = within(vertex, 0, size.vertex - 1);
  const isHex = within(hex, 0, size.hex - 1);
  const isTrack = (x: unknown): x is Track => (TRACKS as readonly unknown[]).includes(x);
  switch (raw['what']) {
    case 'road':
    case 'ship':
      return within(edge, 0, size.edge - 1) && typeof on === 'boolean'
        ? { what: raw['what'], edge, on }
        : 'an edge and on/off expected';
    case 'building':
      return isVertex && (kind === 'settlement' || kind === 'city' || kind === null)
        ? { what: 'building', vertex, kind }
        : 'a vertex and a building expected';
    case 'rampart':
      return isVertex && typeof on === 'boolean'
        ? { what: 'rampart', vertex, on }
        : 'a vertex and on/off expected';
    case 'knight':
      return isVertex && within(level, 0, 3) && typeof active === 'boolean'
        ? { what: 'knight', vertex, level: level as 0 | KnightLevel, active }
        : 'a vertex and a knight level 0-3 expected';
    case 'robber':
    case 'pirate':
      return isHex ? { what: raw['what'], hex } : 'hex out of range';
    case 'caravan':
      return isHex || hex === null ? { what: 'caravan', hex } : 'hex out of range';
    case 'capital':
      return isTrack(track) && isVertex
        ? { what: 'capital', track, vertex }
        : 'a track and a vertex expected';
    case 'token':
      return isHex && within(token, 2, 12) && token !== 7
        ? { what: 'token', hex, token }
        : 'a hex and a number 2-12 without 7 expected';
    case 'level':
      return isTrack(track) && within(level, 0, MAX_IMPROVEMENT)
        ? { what: 'level', track, level }
        : 'a track and a level 0-5 expected';
    case 'medals':
    case 'army':
      return within(count, 0, MAX_COUNT) ? { what: raw['what'], count } : 'count out of range';
    case 'raiders':
      return within(step, 0, RAIDER_TRACK - 1) ? { what: 'raiders', step } : 'step out of range';
    case 'award':
      return (award === 'longestRoad' || award === 'largestArmy') && typeof on === 'boolean'
        ? { what: 'award', award, on }
        : 'an award and on/off expected';
    default:
      return 'unknown correction';
  }
}

// ---------- the change itself ----------

function fixEdge(s: GameState, p: PlayerId, f: Of<'road' | 'ship'>): Changed {
  if (f.what === 'ship' && s.sea === undefined) return notHere();
  const ships = s.sea?.ships ?? [];
  const now = f.what === 'road' ? s.edges[f.edge] : ships[f.edge];
  if (!f.on && now !== p) return no(`no ${f.what} of that player there`);
  if (f.on && ((s.edges[f.edge] ?? null) !== null || (ships[f.edge] ?? null) !== null))
    return no('that edge is taken', 'OCCUPIED');
  if (f.what === 'road') return { ...s, edges: setAt(s.edges, f.edge, f.on ? p : null) };
  if (f.on && shipsLeft(s, p) <= 0) return no('no ships left', 'NO_PIECES');
  return withSea(s, {
    ships: setAt(ships, f.edge, f.on ? p : null),
    built: (s.sea?.built ?? []).filter((e) => e !== f.edge),
  });
}

function fixBuilding(s: GameState, p: PlayerId, f: Of<'building'>, events: GameEvent[]): Changed {
  const b = s.vertices[f.vertex] ?? null;
  if (b !== null && b.owner !== p) return no('another player stands there', 'OCCUPIED');
  if (b === null && f.kind === null) return no('no building there');
  if (b === null && knightAt(s, f.vertex) !== null) return no('a knight stands there', 'OCCUPIED');
  if (b === null && !vertexFreeForSettlement(s, f.vertex))
    return no('too close to another settlement', 'DISTANCE_RULE');
  if (f.kind === null && s.setup.pendingRoadFrom === f.vertex)
    return no('undo that building instead');
  const next: GameState = {
    ...s,
    vertices: setAt(s.vertices, f.vertex, f.kind === null ? null : { owner: p, kind: f.kind }),
  };
  if (next.sea === undefined) return next;
  if (f.kind !== null) return b === null ? islandBonus(next, p, f.vertex, events) : next;
  // the points of an island go with the last building on it
  const isle = islandOf(next, f.vertex);
  if (next.vertices.some((x, v) => x?.owner === p && islandOf(next, v) === isle)) return next;
  return withSea(next, {
    bonus: next.sea.bonus.map((got, i) => (i === p ? got.filter((x) => x !== isle) : got)),
  });
}

function fixKnight(s: GameState, p: PlayerId, f: Of<'knight'>): Changed {
  if (s.exp === undefined) return notHere();
  // a setup building may stand anywhere, and does not look for knights
  if (s.phase.startsWith('setup')) return no('no knights during setup');
  const k = knightAt(s, f.vertex);
  if (k !== null && k.owner !== p) return no('another player stands there', 'OCCUPIED');
  if (k === null && s.vertices[f.vertex] !== null) return no('a building stands there', 'OCCUPIED');
  if (k === null && f.level === 0) return no('no knight there');
  const rest = s.exp.knights.filter((x) => x.vertex !== f.vertex);
  if (f.level === 0) return withExp(s, { knights: rest });
  const knight = {
    vertex: f.vertex,
    owner: p,
    level: f.level,
    active: f.active,
    locked: f.active && (k?.locked ?? false),
    promoted: k?.promoted ?? false,
  };
  return withExp(s, {
    // a knight that stays keeps its place in the list
    knights: k === null ? [...rest, knight] : s.exp.knights.map((x) => (x === k ? knight : x)),
  });
}

function fixAward(s: GameState, p: PlayerId, f: Of<'award'>): Changed {
  if (f.award === 'largestArmy' && s.exp !== undefined) return notHere();
  const n = seatsOf(s).map((q) =>
    f.award === 'longestRoad' ? longestRoadLength(s, q) : (s.players[q]?.knightsPlayed ?? 0),
  );
  const min = f.award === 'longestRoad' ? LONGEST_ROAD_MIN : LARGEST_ARMY_MIN;
  if ((n[p] as number) < min || n[p] !== Math.max(...n))
    return no('that player does not have the most');
  if (!f.on) {
    if (s.awards[f.award] !== p) return no('that player does not hold it');
    return n.filter((x) => x === n[p]).length > 1
      ? { ...s, awards: { ...s.awards, [f.award]: null } }
      : no('that player alone has the most');
  }
  return { ...s, awards: { ...s.awards, [f.award]: p } };
}

function change(s: GameState, p: PlayerId, f: Fix, events: GameEvent[]): Changed {
  const x = s.exp;
  switch (f.what) {
    case 'road':
    case 'ship':
      return fixEdge(s, p, f);
    case 'building':
      return fixBuilding(s, p, f, events);
    case 'knight':
      return fixKnight(s, p, f);
    case 'award':
      return fixAward(s, p, f);
    case 'rampart': {
      if (x === undefined) return notHere();
      const b = s.vertices[f.vertex];
      if (b?.owner !== p || b.kind !== 'city') return no('no city of that player there');
      const rest = x.ramparts.filter((v) => v !== f.vertex);
      return withExp(s, { ramparts: f.on ? [...rest, f.vertex] : rest });
    }
    case 'robber':
      return { ...s, robber: f.hex };
    case 'pirate':
      return s.sea === undefined ? notHere() : withSea(s, { pirate: f.hex });
    case 'caravan':
      if (x === undefined) return notHere();
      if (f.hex === null)
        return x.caravan?.owner === p
          ? withExp(s, { caravan: null })
          : no('that player does not hold it');
      if (TERRAIN_RESOURCE[s.board.hexes[f.hex]?.terrain ?? 'desert'] === null)
        return no('that land makes no card');
      return withExp(s, { caravan: { owner: p, hex: f.hex } });
    case 'capital': {
      if (x === undefined) return notHere();
      if ((x.improvements[p]?.[f.track] ?? 0) < CAPITAL_LEVEL) return no('a capital needs level 4');
      if (!leadersOf(s, f.track).includes(p)) return no('another player is at level 5');
      if (!freeCities(s, p).includes(f.vertex)) return no('no city of that player is free there');
      return withExp(s, { metropolis: { ...x.metropolis, [f.track]: f.vertex } });
    }
    case 'token': {
      const h = s.board.hexes[f.hex];
      if (h === undefined || h.token === null) return no('that land has no number');
      const hexes = setAt(s.board.hexes, f.hex, { ...h, token: f.token });
      return { ...s, board: { ...s.board, hexes } };
    }
    case 'level': {
      if (x === undefined) return notHere();
      return withExp(s, {
        improvements: x.improvements.map((r, i) => (i === p ? { ...r, [f.track]: f.level } : r)),
      });
    }
    case 'medals':
      return x === undefined ? notHere() : withExp(s, { medals: setAt(x.medals, p, f.count) });
    case 'raiders':
      return x === undefined ? notHere() : withExp(s, { raiders: f.step });
    case 'army':
      if (x !== undefined) return notHere();
      return {
        ...s,
        players: s.players.map((pl, i) => (i === p ? { ...pl, knightsPlayed: f.count } : pl)),
      };
  }
}

// ---------- what hangs on it ----------

/** Pieces left in the box, from the pieces on the map. */
function recount(s: GameState): GameState {
  const players = s.players.map((pl, p) => {
    const of = (kind: string) => s.vertices.filter((b) => b?.owner === p && b.kind === kind).length;
    return {
      ...pl,
      piecesLeft: {
        settlement: 5 - of('settlement'),
        city: 4 - of('city'),
        road: 15 - s.edges.filter((e) => e === p).length,
      },
    };
  });
  return { ...s, players };
}

/** Unlike in play, a corrected count can also go down. A tie nobody held stays open. */
function repairArmy(s: GameState, events: GameEvent[]): GameState {
  const n = s.players.map((pl) => pl.knightsPlayed);
  const top = Math.max(...n);
  const holder = s.awards.largestArmy;
  if (holder !== null && top >= LARGEST_ARMY_MIN && n[holder] === top) return s;
  const leaders = seatsOf(s).filter((p) => n[p] === top && top >= LARGEST_ARMY_MIN);
  const next = leaders.length === 1 ? (leaders[0] as PlayerId) : null;
  if (next === holder) return s;
  events.push({ type: 'largest_army_changed', holder: next });
  return { ...s, awards: { ...s.awards, largestArmy: next } };
}

/** The seats that could hold a track's capital: the highest level, from 4 up. */
function leadersOf(s: GameState, track: Track): PlayerId[] {
  const levels = X(s).improvements.map((r) => r[track]);
  const top = Math.max(...levels);
  return top < CAPITAL_LEVEL ? [] : seatsOf(s).filter((p) => levels[p] === top);
}

/** Capitals that nobody holds and nobody is being asked about, with who may hold them. */
export function capitalsDue(s: GameState): { track: Track; players: PlayerId[] }[] {
  if (s.exp === undefined) return [];
  const { metropolis, choice } = s.exp;
  return TRACKS.flatMap((track) => {
    const players = leadersOf(s, track);
    const asked = choice?.kind === 'capital' && choice.track === track;
    return metropolis[track] === null && !asked && players.length > 0 ? [{ track, players }] : [];
  });
}

/**
 * Ramparts need their city. A capital needs a city whose owner is at the highest level: it moves
 * when that leaves one seat with one city for it. Otherwise the table is asked.
 */
function repairCities(
  before: GameState,
  s: GameState,
  a: Extract<Action, { type: 'correct' }>,
  events: GameEvent[],
): GameState {
  const city = (v: number | null) => v !== null && s.vertices[v]?.kind === 'city';
  let next = withExp(s, { ramparts: X(s).ramparts.filter(city) });
  for (const track of TRACKS) {
    const at = X(next).metropolis[track];
    const holder = at !== null && city(at) ? (s.vertices[at]?.owner ?? null) : null;
    const leaders = leadersOf(next, track);
    // level 5 taken back to 4: it may have taken the capital from another seat at 4
    const lowered =
      a.fix.what === 'level' &&
      a.fix.track === track &&
      a.fix.level === CAPITAL_LEVEL &&
      X(before).improvements[a.player]?.[track] === MAX_IMPROVEMENT;
    if (holder !== null && leaders.includes(holder)) {
      if (lowered && holder === a.player && leaders.length > 1)
        events.push({ type: 'capital_due', track, players: leaders });
      continue;
    }
    next = withExp(next, { metropolis: { ...X(next).metropolis, [track]: null } });
    const c = X(next).choice;
    const asked = c?.kind === 'capital' && c.track === track ? c : null;
    // a question at level 5 means someone else held it until then
    const others = leaders.filter((p) => p !== a.player);
    const heirs = asked?.owner === a.player && lowered && others.length > 0 ? others : leaders;
    if (asked !== null && heirs.includes(asked.owner)) continue;
    const heir = heirs.length === 1 ? (heirs[0] as PlayerId) : null;
    if (heir === null) continue;
    const [vertex, ...more] = freeCities(next, heir);
    if (vertex !== undefined && more.length === 0) {
      next = withExp(next, { metropolis: { ...X(next).metropolis, [track]: vertex } });
      events.push({ type: 'capital_claimed', player: heir, track, vertex });
    } else if (asked !== null && vertex !== undefined) {
      next = withExp(next, { choice: { ...asked, owner: heir, options: [vertex, ...more] } });
    }
  }
  return next;
}

/** The pending question on the corrected map; null when there is nothing left to ask. */
function refresh(s: GameState, c: Choice, events: GameEvent[]): Choice | null {
  switch (c.kind) {
    case 'pillage': {
      const queue = c.queue.filter((p) => pillageable(s, p).length > 0);
      return queue.length > 0 ? { ...c, queue } : null;
    }
    case 'relocate': {
      const options = c.surrendered
        ? knightSpots(s, c.owner)
        : relocationOptions(s, c.owner, c.from);
      if (options.length > 0) return { ...c, options };
      events.push({ type: 'knight_relocated', player: c.owner, from: c.from, to: null });
      return null;
    }
    case 'surrender':
      return knightsOf(s, c.owner).length > 0 ? c : null;
    case 'capital': {
      const options = freeCities(s, c.owner);
      const due = X(s).metropolis[c.track] === null && leadersOf(s, c.track).includes(c.owner);
      return due && options.length > 0 ? { ...c, options } : null;
    }
    default:
      return c; // a table asks nothing about cards
  }
}

function repairWaiting(s: GameState, events: GameEvent[]): GameState {
  const c = s.exp?.choice ?? null;
  if (c !== null) {
    const choice = refresh(s, c, events);
    const next = withExp(s, { choice });
    return choice === null ? continueAfterChoice(next, events) : next;
  }
  if (s.phase === 'road_building' && !anyFreeSpot(s, s.current)) {
    const done = s.sea === undefined ? s : withSea(s, { roadsOnly: false });
    return changePhase({ ...done, freeRoads: 0 }, turnPhase(s), events);
  }
  return s;
}

export function correct(s: GameState, a: Extract<Action, { type: 'correct' }>): StepResult {
  const events: GameEvent[] = [{ type: 'corrected', player: a.player, fix: a.fix }];
  const changed = change(s, a.player, a.fix, events);
  if ('refuse' in changed) return fail(changed.refuse, changed.why);
  let next = recount(changed);
  if (next.exp !== undefined) next = repairCities(s, next, a, events);
  if (next.players.some((p) => Object.values(p.piecesLeft).some((n) => n < 0)))
    return fail('NO_PIECES', 'no such piece left');
  if (a.fix.what !== 'award') {
    next = updateLongestRoad(next, events);
    if (next.exp === undefined) next = repairArmy(next, events);
  }
  next = repairWaiting(next, events);
  for (const due of capitalsDue(next)) events.push({ type: 'capital_due', ...due });
  if (JSON.stringify(next) === JSON.stringify(s)) return fail('BAD_CHOICE', 'nothing to correct');
  const [problem] = checkInvariants(next);
  if (problem !== undefined) return fail('BAD_CHOICE', problem);
  const actor = next.phase === 'exp_choice' ? choiceActor(next) : next.current;
  if (actor === null || getLegalActions(next, actor).length === 0)
    return fail('BAD_CHOICE', 'the game could not go on from there');
  return { state: next, events };
}
