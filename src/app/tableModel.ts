/** Works out what a table shows from its session. Every rule is asked of the engine. */
import {
  COMMODITIES,
  RESOURCES,
  TRACKS,
  bankRatio,
  contributions,
  exchangeRatio,
  longestRoadLength,
  seatsOf,
  shipsLeft,
  victoryPoints,
  type Card,
  type CardCounts,
  type GameEvent,
  type GameState,
  type PlayerId,
  type TableLogEntry,
  type TableSession,
  type Track,
} from '../engine';
import { cardName, cardPart, t } from '../ui';
import type { Gain, Results, SeatView, ThrowView } from '../ui/table/view';
import { scoreParts } from './score';

type Done = Extract<TableLogEntry, { kind: 'action' }>;
type Found<T extends GameEvent['type']> = Extract<GameEvent, { type: T }>;

/** What the bank asks below its usual four. One price for everything is said once, not eight times. */
export function ratesText(rates: SeatView['rates']): string {
  const usual = Math.max(...rates.map(([, n]) => n));
  return [
    ...(usual < 4 ? [`${usual}:1`] : []),
    ...rates
      .filter(([, n]) => n < usual)
      .map(([card, n]) => t('table.rate', { card: cardName(card), n })),
  ].join(t('log.sep'));
}

/** What was done and not taken back. */
export function lived(log: readonly TableLogEntry[]): Done[] {
  const out: Done[] = [];
  for (const e of log)
    if (e.kind === 'undo') out.pop();
    else out.push(e);
  return out;
}

/** Where the last entry that `is` right stands, or -1. */
const lastWhere = (done: readonly Done[], is: (e: Done) => boolean): number => {
  for (let i = done.length - 1; i >= 0; i--) if (is(done[i] as Done)) return i;
  return -1;
};

const of = <T extends GameEvent['type']>(events: readonly GameEvent[], type: T): Found<T>[] =>
  events.filter((e): e is Found<T> => e.type === type);
const rolled = (e: Done): Found<'dice_rolled'> | undefined => of(e.events, 'dice_rolled')[0];

/** The last throw, with whoever threw it. */
export function lastThrow(s: GameState, done: readonly Done[]): ThrowView | null {
  const entry = done[lastWhere(done, (e) => rolled(e) !== undefined)];
  const roll = entry && rolled(entry);
  if (!roll || !entry) return null;
  return {
    dice: roll.dice,
    omen: of(entry.events, 'omen_rolled')[0]?.face ?? null,
    by: roll.player,
    now: s.lastRoll !== null,
  };
}

const add = (a: CardCounts, card: Card, n: number): CardCounts => ({
  ...a,
  [card]: (a[card] ?? 0) + n,
});

/** Everything `events` give, for each seat in turn order from `first`. */
function gainsOf(
  events: readonly GameEvent[],
  order: readonly PlayerId[],
): { gains: Gain[]; none: PlayerId[] } {
  const got = new Map<PlayerId, Gain>();
  const give = (player: PlayerId, change: (g: Gain) => Gain) =>
    got.set(player, change(got.get(player) ?? { player, cards: {}, any: 0 }));
  for (const e of events)
    switch (e.type) {
      case 'resources_produced':
        give(e.player, (g) => ({ ...g, cards: add(g.cards, e.resource, e.amount) }));
        break;
      case 'commodities_produced':
        give(e.player, (g) => ({ ...g, cards: add(g.cards, e.commodity, e.amount) }));
        break;
      case 'setup_resources_granted':
        for (const r of RESOURCES)
          if (e.resources[r] > 0)
            give(e.player, (g) => ({ ...g, cards: add(g.cards, r, e.resources[r]) }));
        break;
      case 'gold_due':
        give(e.player, (g) => ({ ...g, any: g.any + e.count }));
        break;
      case 'academy_due':
        give(e.player, (g) => ({ ...g, any: g.any + 1 }));
        break;
    }
  return {
    gains: order.flatMap((p) => got.get(p) ?? []),
    none: order.filter((p) => !got.has(p)),
  };
}

/**
 * What the last throw asks of the hands, or the end of the setup when nobody has thrown yet. Null
 * while a lost city still has to be chosen: until then nobody knows who is paid what.
 */
export function resultsOf(s: GameState, done: readonly Done[]): Results | null {
  if (s.phase.startsWith('setup') || s.exp?.choice?.kind === 'pillage') return null;
  const at = lastWhere(done, (e) => rolled(e) !== undefined);
  const roll = done[at] && rolled(done[at]);
  const later = done.slice(at + 1);
  const stop = later.findIndex((e) => e.action.type !== 'pillage_city');
  const events = (roll ? done.slice(at, stop < 0 ? undefined : at + 1 + stop) : done).flatMap(
    (e) => e.events,
  );
  const by = roll?.player ?? 0;
  const seats = seatsOf(s);
  const order = seats.map((i) => ((by + i) % seats.length) as PlayerId);
  const attack = of(events, 'raiders_attack')[0];
  const due = of(events, 'boon_due');
  const gate = due.find((e) => e.track !== null)?.track;
  const sorted = (players: readonly PlayerId[]) => order.filter((p) => players.includes(p));
  const limits = of(events, 'discard_limits')[0]?.limits ?? null;
  const blocked = of(events, 'land_blocked');
  return {
    dice: roll?.dice ?? null,
    omen: of(events, 'omen_rolled')[0]?.face ?? null,
    by,
    raid: attack
      ? {
          strength: attack.strength,
          defense: attack.defense,
          defended: attack.defended,
          shares: of(events, 'raid_shares')[0]?.shares ?? [],
          lost: sorted(of(events, 'city_pillaged').map((e) => e.player)),
          guardian: of(events, 'guardian_awarded')[0]?.player ?? null,
          tied: sorted(due.filter((e) => e.track === null).map((e) => e.player)),
        }
      : null,
    gate: gate
      ? { track: gate, players: sorted(due.filter((e) => e.track === gate).map((e) => e.player)) }
      : null,
    ...(limits === null ? gainsOf(events, order) : { gains: [], none: [] }),
    blocked: blocked.map((e) => ({ player: e.player, cards: e.cards, any: e.gold })),
    held: s.board.hexes[blocked[0]?.hex ?? -1]?.terrain ?? null,
    limits,
    robber:
      limits === null
        ? null
        : of(events, 'phase_changed').some((e) => e.to === 'move_robber')
          ? 'move'
          : 'waits',
  };
}

/** Nothing happened since the throw (or the setup) that the window tells about. */
export const justHappened = (s: GameState, done: readonly Done[]): boolean => {
  const last = done.at(-1);
  if (!last) return false;
  if (last.action.type === 'pillage_city' || rolled(last) !== undefined) return true;
  const { type } = last.action;
  return (
    (type === 'place_setup_road' || type === 'place_setup_ship') && !s.phase.startsWith('setup')
  );
};

/** The real cards the last step costs. */
export function paymentOf(done: readonly Done[]): Found<'payment_due'> | null {
  const due = of(done.at(-1)?.events ?? [], 'payment_due')[0];
  return due && Object.keys(due.cards).length > 0 ? due : null;
}

/** What the last step still leaves to the hands, in words; null when it was all on the map. */
export function handsLeft(
  events: readonly GameEvent[],
  name: (p: PlayerId) => string,
): string | null {
  const names = (who: readonly PlayerId[]) => who.map(name).join(t('log.sep'));
  const due = of(events, 'rob_due')[0];
  if (due) {
    if (due.victims.length === 0) return t('table.robNone');
    const one = due.victims.length === 1;
    return t(one ? 'table.robOne' : due.each ? 'table.robEach' : 'table.rob', {
      name: name(due.player),
      names: names(due.victims),
    });
  }
  const hand = of(events, 'card_by_hand')[0];
  if (hand?.count !== undefined)
    return t('card.takes', {
      name: name(hand.player),
      n: hand.count,
      card: cardName(hand.card === 'canal_works' ? 'grain' : 'ore'),
    });
  const laid = hand ?? of(events, 'boon_played')[0];
  // these dice were thrown and paid out already
  const what = laid && laid.card !== 'fate_weaver' && cardPart(laid.card, 'people');
  if (!what) return null;
  return hand?.players ? t('card.affects', { names: names(hand.players), what }) : what;
}

const cardsOf = (s: GameState): readonly Card[] =>
  s.exp ? [...RESOURCES, ...COMMODITIES] : RESOURCES;

export function seatView(t: TableSession, done: readonly Done[], p: PlayerId): SeatView {
  const { state: s } = t;
  const player = s.players[p] as GameState['players'][number];
  const last = done[lastWhere(done, (e) => rolled(e)?.player === p)];
  const dice = last && rolled(last)?.dice;
  const added = s.table?.points[p] ?? 0;
  return {
    id: p,
    name: t.names[p] ?? '',
    points: victoryPoints(s, p),
    score: scoreParts(s, p).flatMap((x) => {
      if (x.key !== 'cards') return [x];
      const points = x.points - added;
      return points > 0 ? [{ ...x, points }] : [];
    }),
    added,
    road: { length: longestRoadLength(s, p), held: s.awards.longestRoad === p },
    army: {
      strength: s.exp ? (contributions(s)[p] ?? 0) : player.knightsPlayed,
      held: s.awards.largestArmy === p,
    },
    medals: s.exp?.medals[p] ?? 0,
    capitals: TRACKS.filter((k: Track) => {
      const v = s.exp?.metropolis[k] ?? null;
      return v !== null && s.vertices[v]?.owner === p;
    }),
    levels: s.exp?.improvements[p] ?? null,
    pieces: { ...player.piecesLeft, ship: s.sea ? shipsLeft(s, p) : null },
    rates: cardsOf(s).map((c) => [
      c,
      s.exp ? exchangeRatio(s, p, c) : bankRatio(s, p, c as (typeof RESOURCES)[number]),
    ]),
    last: dice ? dice[0] + dice[1] : null,
  };
}
