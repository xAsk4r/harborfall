/** A choice of several steps in words: what is asked, and what each answer is called. Both modes. */
import type { Action, PlayerId, Resource, Track } from '../engine';
import {
  boonName,
  boonText,
  cardName,
  comName,
  resName,
  t,
  trackName,
  type ChoiceModel,
  type ChoiceOption,
} from '../ui';
import { intentOf, nextSteps, type IntentId, type Narrowed, type Step } from './intent';

/**
 * The open multi-step choice: an intent (or the knights sub-menu) and the steps picked so far.
 * `route` asks whether a road or a ship goes on one edge that takes both.
 */
export type OpenIntent =
  | { readonly id: IntentId | 'knights'; readonly chosen: readonly Step[] }
  | { readonly id: 'route'; readonly chosen: readonly Step[]; readonly edge: number };
type RouteAction = Extract<
  Action,
  { type: 'place_setup_road' | 'place_setup_ship' | 'build_road' | 'build_ship' }
>;
export const pieceOf = (a: RouteAction): 'road' | 'ship' =>
  a.type === 'place_setup_ship' || a.type === 'build_ship' ? 'ship' : 'road';
export const KNIGHT_INTENTS: readonly IntentId[] = [
  'knight_build',
  'knight_activate',
  'knight_promote',
  'knight_move',
  'knight_chase',
];
const PROMPT_TEXT = {
  pillage_city: 'prompt.pillage',
  academy_pick: 'prompt.academy',
  relocate_knight: 'prompt.relocate',
  draw_boon: 'prompt.drawBoon',
  discard_boon: 'prompt.discardBoon',
  give_cards: 'prompt.give',
  take_cards: 'prompt.take',
  take_boon: 'prompt.spy',
  surrender_knight: 'prompt.surrender',
  place_capital: 'prompt.capital',
  pick_gold: 'prompt.gold',
} as const;

/** Arabic label for an option step key such as `track:council` or `hand:wood1,fabric2`. */
function optionLabel(key: string, name: (p: PlayerId) => string): string {
  const [kind, val = ''] = key.split(':') as [string, string | undefined];
  switch (kind) {
    case 'track':
      return trackName(val as Track);
    case 'give':
      return t('choice.give', { card: cardName(val as Resource) });
    case 'get':
      return t('choice.get', { card: cardName(val as Resource) });
    case 'res':
      return resName(val as Resource);
    case 'com':
      return comName(val as 'fabric');
    case 'card':
      return boonName(val as never);
    case 'player':
      return name(Number(val) as PlayerId);
    case 'piece':
      return t(`piece.${val as 'robber' | 'pirate' | 'road' | 'ship'}`);
    case 'die':
      return t('choice.die', { n: val });
    case 'hand': {
      if (val === '') return t('choice.empty');
      return val
        .split(',')
        .map((p) => {
          const m = /^([a-z]+)(\d+)$/.exec(p);
          return m ? `${m[2]} ${cardName(m[1] as Resource)}` : p;
        })
        .join(t('log.sep'));
    }
    default:
      return key;
  }
}

/** Road and ship actions for the edge being asked about. */
export const routesOn = (edge: number, legal: readonly Action[]): RouteAction[] =>
  legal.flatMap((a) =>
    (a.type === 'place_setup_road' ||
      a.type === 'place_setup_ship' ||
      a.type === 'build_road' ||
      a.type === 'build_ship') &&
    a.edge === edge
      ? [a]
      : [],
  );

/** The next steps of an open choice; null when it has nothing left to offer. */
export function stepsFor(
  intent: OpenIntent,
  legal: readonly Action[],
  phase: string,
  sea: boolean,
): Narrowed | null {
  if (intent.id === 'knights' || intent.id === 'route') return null;
  const cands = legal.filter((a) => intentOf(a, phase, sea) === intent.id);
  return cands.length === 0 ? null : nextSteps(cands, intent.chosen);
}

export interface Asked {
  readonly phase: string;
  /** Ships and the pirate are in this game. */
  readonly sea: boolean;
  /** Cards from gold still owed to whoever is asked. */
  readonly gold: number;
  readonly name: (p: PlayerId) => string;
}

/** The open choice as the screen shows it; null when there is nothing left to ask. */
export function choiceOf(
  intent: OpenIntent,
  legal: readonly Action[],
  { phase, sea, gold, name }: Asked,
): ChoiceModel | null {
  const candidatesOf = (id: IntentId) => legal.filter((a) => intentOf(a, phase, sea) === id);
  if (intent.id === 'knights') {
    const options: ChoiceOption[] = KNIGHT_INTENTS.filter((k) => candidatesOf(k).length > 0).map(
      (k) => ({
        key: `intent:${k}`,
        label: t(
          (k === 'knight_chase' && sea
            ? 'intent.knight_chaseSea'
            : `intent.${k}`) as 'intent.improve',
        ),
      }),
    );
    return {
      title: t('intent.knights'),
      help: t('intent.knightsHelp'),
      options,
      board: false,
      finish: false,
      cancel: true,
    };
  }
  if (intent.id === 'route')
    return {
      title: t('intent.route'),
      help: t('intent.routeHelp'),
      options: routesOn(intent.edge, legal).map((a) => ({
        key: `piece:${pieceOf(a)}`,
        label: t(`piece.${pieceOf(a)}`),
      })),
      board: false,
      finish: false,
      cancel: true,
    };
  const n = stepsFor(intent, legal, phase, sea);
  if (!n) return null;
  const id = intent.id;
  const first = candidatesOf(id)[0];
  const boon = id.startsWith('boon:') ? (id.slice(5) as Parameters<typeof boonName>[0]) : null;
  const title = boon
    ? boonName(boon)
    : id === 'prompt'
      ? t('intent.prompt')
      : t(
          (id === 'knight_chase' && sea
            ? 'intent.knight_chaseSea'
            : `intent.${id}`) as 'intent.improve',
        );
  const picked = intent.chosen[0];
  const help = boon
    ? boonText(boon)
    : id === 'move_ship'
      ? t(picked ? 'intent.move_ship.to' : 'intent.move_ship.from')
      : id === 'blockade'
        ? t(
            picked?.kind === 'opt'
              ? picked.key === 'piece:pirate'
                ? 'intent.blockade.pirate'
                : 'intent.blockade.robber'
              : 'intent.blockade.piece',
          )
        : first?.type === 'pick_gold' && gold > 1
          ? t('prompt.goldMore', { n: gold })
          : id === 'prompt' && first && first.type in PROMPT_TEXT
            ? t(PROMPT_TEXT[first.type as keyof typeof PROMPT_TEXT])
            : '';
  const opts = n.next.flatMap((s) =>
    s.kind === 'opt' ? [{ key: s.key, label: optionLabel(s.key, name) }] : [],
  );
  return {
    title,
    help,
    options: opts.map((o) =>
      o.key.startsWith('die:') ? { ...o, aria: t('choice.dieAria', { n: o.key.slice(4) }) } : o,
    ),
    board: n.next.some((s) => s.kind !== 'opt'),
    finish: n.finish !== null,
    cancel: id === 'blockade' ? picked !== undefined : id !== 'prompt',
    back: id === 'blockade',
  };
}
