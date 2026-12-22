import {
  canonicalJson,
  choiceActor,
  type Action,
  type GameState,
  type PlayerId,
  type PlayerView,
} from '../engine';
import type { Bot, BotRng } from './types';

/** Who must act next: discarders first, then unanswered trade responders, else the active player. */
export function nextActor(s: GameState): PlayerId {
  if (s.phase === 'exp_choice') return (choiceActor(s) ?? s.current) as PlayerId;
  if (s.phase === 'gold') return s.sea?.gold[0] ?? s.current;
  if (s.phase === 'discard') return s.discardsOwed.findIndex((n) => n > 0) as PlayerId;
  if (s.phase === 'main' && s.trade !== null) {
    const i = s.trade.responses.findIndex((r, p) => p !== s.current && r === null);
    if (i >= 0) return i as PlayerId;
  }
  return s.current;
}

export interface Decision {
  readonly action: Action;
  /** True when the bot returned something not in `legal` and the first legal action was used. */
  readonly fallback: boolean;
}

const same = (a: Action, b: Action): boolean => canonicalJson(a) === canonicalJson(b);

/** Routes the situation to the right bot method and checks the answer against `legal`. */
export function decideSync(
  bot: Bot,
  view: PlayerView,
  legal: readonly Action[],
  rng: BotRng,
): Decision {
  const first = legal[0];
  if (first === undefined) throw new Error('decide: no legal actions');
  const me = view.viewer;
  let wanted: Action;
  // expansion discards may include commodities, so the bot picks from the legal list instead
  if (view.phase === 'discard' && view.exp === undefined) {
    wanted = {
      type: 'discard',
      player: me,
      cards: bot.chooseDiscard(view, view.discardsOwed[me] ?? 0, rng),
    };
  } else if (view.phase === 'steal') {
    const victims = legal.flatMap((a) => (a.type === 'steal' ? [a.victim] : []));
    wanted = { type: 'steal', player: me, victim: bot.chooseVictim(view, victims, rng) };
  } else if (
    view.phase === 'main' &&
    view.trade !== null &&
    me !== view.current &&
    legal.some((a) => a.type === 'reject_trade')
  ) {
    const r = bot.respondToTrade(view, view.trade, rng);
    wanted =
      r === 'accept'
        ? { type: 'accept_trade', player: me }
        : r === 'reject'
          ? { type: 'reject_trade', player: me }
          : { type: 'counter_trade', player: me, give: r.counter.give, want: r.counter.want };
    // a counter the engine would refuse (e.g. proposer lacks the card) degrades to a rejection
    if (!legal.some((a) => same(a, wanted))) wanted = { type: 'reject_trade', player: me };
  } else {
    wanted = bot.chooseAction(view, legal, rng);
  }
  const ok = legal.some((a) => same(a, wanted));
  return ok ? { action: wanted, fallback: false } : { action: first, fallback: true };
}

/** Async so the same call can later run in a Web Worker. */
export async function decide(
  bot: Bot,
  view: PlayerView,
  legal: readonly Action[],
  rng: BotRng,
): Promise<Action> {
  return decideSync(bot, view, legal, rng).action;
}
