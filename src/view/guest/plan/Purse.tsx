/**
 * Where the money of a plan goes: a field for every stop, as wide as what it costs, in the colour of the place, and what is left.
 * The knob beside it is alive: another sum lays the plan again, and „Cofnij” brings back what somebody has moved by hand.
 */
import { useEffect, useRef, useState } from 'react';
import { currencyIn, data, useTown, type ApiError } from '../../api';
import type { PlanDraft, PlanPlaceRef, PlanRequest } from '../../api/contract';
import { PLANNER } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Chip, Count, feel, say } from '../../kit';
import { barwa } from '../../theme';
import { Refusal } from '../ekipa/parts';
import { Knob } from '../miasto/Knob';
import { words } from '../miasto/words';
import { draftOf, perPerson, stepOf, SUMS, turned, type Money } from './asked';
import type { Bench } from './bench';
import { copy } from './copy';
import { isPlenty, lengthOf, peopleOf, signOf } from './days';
import { keepMoney, readMoney } from './money';

/** A day of a trip has a colour of its own, in the bar and on its tab. */
export const DAY_HUES = [37, 293, 91, 350, 203, 125, 325, 262] as const;
export const dayHue = (day: number): number => DAY_HUES[day % DAY_HUES.length]!;
const WAIT_MS = 220;

export interface Wallet {
  money: Money;
  busy: boolean;
  error: ApiError | null;
  /** What lies on the table is the planner’s own, stop by stop. */
  own: boolean;
  /** „Inaczej” is the planner’s own too. */
  laid(refs: readonly PlanPlaceRef[]): void;
  turn(sum: number | null): void;
  each(each: boolean): void;
}

/** The sum on the knob, and the plan that follows it. `fresh` = the planner has just laid it, nobody has saved or cut it yet. */
export function useWallet(bench: Bench, asked: PlanRequest, fresh = false): Wallet {
  const t = useT(copy);
  const currency = usePlanCurrency(bench.draft);
  const people = peopleOf(asked);
  const [money, setMoney] = useState<Money>(() => {
    const each = readMoney(currency).each;
    return { each, people, sum: asked.budgetGrosze === null ? null : Math.round((asked.budgetGrosze / 100) * (each ? 1 : people)) };
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const latest = useRef(bench);
  latest.current = bench;
  const timer = useRef(0);
  const nth = useRef(0);
  /** What the planner laid itself. Anything else on the table was moved by hand. */
  const own = useRef(signOf(bench.refs));
  const known = useRef(fresh);
  useEffect(() => () => {
    clearTimeout(timer.current);
    nth.current = -1;
  }, []);
  const lay = async (next: Money) => {
    const mine = ++nth.current;
    const wish: PlanRequest = { ...latest.current.request, budgetGrosze: perPerson(next) };
    setBusy(true);
    const answer = await data.ask('plans.generate', wish);
    if (mine !== nth.current) return;
    setBusy(false);
    setError(answer.ok ? null : answer.error);
    if (!answer.ok) return feel('odmowa');
    const { refs, stays, request } = latest.current;
    const laid = draftOf(answer.value, '');
    const before = signOf(refs);
    const byHand = refs.length > 0 && before !== own.current;
    own.current = signOf(laid.stops);
    known.current = true;
    // An empty answer has nothing to hold on to: the wish itself stays, with the new sum.
    latest.current.put(laid.stops, {}, laid.stops.length ? laid.request : wish, laid.shorts);
    if (own.current === before) return;
    feel('klocek');
    if (byHand) say(t('laidAnew'), { undo: () => { nth.current++; latest.current.put(refs, stays, request); setMoney(money); } });
  };
  return {
    money, busy, error, own: known.current && signOf(bench.refs) === own.current,
    laid(refs) {
      own.current = signOf(refs);
      known.current = true;
    },
    turn(sum) {
      const next = { ...money, sum };
      setMoney(next);
      keepMoney(currency, next);
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void lay(next), WAIT_MS);
    },
    each(each) {
      if (each === money.each) return;
      feel('wybor');
      const next = { ...money, each, sum: turned(money, each) };
      setMoney(next);
      keepMoney(currency, next);
    },
  };
}

/** The currency of the town the plan is for. */
export function usePlanCurrency(draft: PlanDraft | undefined) {
  const { town } = useTown();
  return draft?.currency ?? currencyIn(town);
}

/** „Razem” multiplies every price on the screen, so the cards, the days and the bar always add up. */
export const timesOf = (bench: Bench, wallet: Wallet | undefined): number => (wallet && !wallet.money.each ? peopleOf(bench.request) : 1);

/** The planner’s own plan, and more money would not make it any better. */
export const plentyOf = ({ request, refs, days, draft }: Bench, wallet: Wallet | undefined): boolean =>
  Boolean(wallet?.own && refs.length && draft && isPlenty(request, draft.stops, days.map(({ short }) => short), draft.currency ?? 'PLN'));

/** Without a wallet nothing can be turned: somebody else’s plan. */
export function Purse({ bench, wallet }: { bench: Bench; wallet?: Wallet | undefined }) {
  const t = useT(copy);
  const o = useT(words);
  const f = useFormat();
  const { draft, request } = bench;
  const currency = usePlanCurrency(draft);
  const people = peopleOf(request);
  const each = wallet?.money.each ?? true;
  const times = timesOf(bench, wallet);
  const stops = bench.refs.length ? (draft?.stops ?? []) : [];
  const spent = stops.reduce((all, { costGrosze }) => all + (costGrosze ?? 0), 0) * times;
  const asks = stops.filter(({ costGrosze }) => costGrosze === null);
  const unknown = asks.length;
  /** Looking around a shop costs nothing, a table without a price does. */
  const reserve = asks.some(({ place }) => !(PLANNER.browse as readonly string[]).includes(place.kind ?? ''));
  const whole = wallet ? (wallet.money.sum === null ? null : wallet.money.sum * 100) : request.budgetGrosze === null ? null : request.budgetGrosze * times;
  const left = whole === null ? null : whole - spent;
  const over = left !== null && left < 0;
  const all = Math.max(spent, whole ?? 0) || 1;
  const long = lengthOf(request) > 1;
  const cash = (grosze: number) => f.money(grosze, { currency });
  // With a price nobody knows „at least” is spent, so „up to” is left, and never „to the last coin”.
  const rest = left === null ? null : over ? t('over', { money: cash(-left) }) : left ? t(unknown ? 'leftMost' : 'left', { money: cash(left) }) : whole && !unknown ? t('exact') : null;
  const parts = long
    ? bench.days.map(({ day, costGrosze }) => ({ key: `d${day}`, hue: dayHue(day), name: t('dayN', { n: day + 1 }), grosze: costGrosze * times }))
    : stops.map(({ place, costGrosze }) => ({ key: `${place.type}:${place.id}`, hue: { id: place.id }, name: f.pick(place.name), grosze: (costGrosze ?? 0) * times }));
  const paid = parts.filter(({ grosze }) => grosze > 0);
  const sums = SUMS[currency];
  return (
    <section className="pl-purse" data-over={over || undefined} data-busy={wallet?.busy || undefined} aria-label={t('costLabel')}>
      <div className="pl-purse-top">
        {wallet ? (
          <Knob size={146} step={stepOf(sums, wallet.money.sum)} last={sums.length} label={t('budgetLabel')} text={wallet.money.sum === null ? '∞' : cash(wallet.money.sum * 100)} note={wallet.money.sum === null ? t('noLimit') : t(each ? 'perPerson' : 'perAll')} onStep={(step) => wallet.turn(sums[step] ?? null)} />
        ) : null}
        <div>
          {unknown && !spent ? <p className="pl-spent"><small>{t('priceThere')}</small><b>?</b></p>
            : <p className="pl-spent"><small>{t(unknown ? 'spendAtLeast' : 'spend')}</small><b><Count value={spent} format={(now) => cash(now === spent ? now : Math.round(now / 100) * 100)} /></b></p>}
          {rest ? <p className="pl-rest" role="status">{rest}</p> : null}
          {wallet && people > 1 ? (
            <div className="pl-each" role="group" aria-label={t('budgetLabel')}>
              <Chip on={each} onPress={() => wallet.each(true)}>{t('perPerson')}</Chip>
              <Chip on={!each} onPress={() => wallet.each(false)}>{t('perAll')}</Chip>
            </div>
          ) : null}
        </div>
      </div>
      {paid.length || (left !== null && left > 0) ? (
        <div className="pl-bar" role="img" aria-label={[...paid.map(({ name, grosze }) => `${name}: ${cash(grosze)}`), left !== null && left > 0 ? rest : null].filter(Boolean).join(', ')}>
          {paid.map(({ key, hue, grosze }, i) => (
            <i key={key} {...barwa(hue)} style={{ flexGrow: grosze / all, '--i': i } as React.CSSProperties}>{grosze / all > (grosze % 100 ? 0.23 : 0.15) ? <span>{cash(grosze)}</span> : null}</i>
          ))}
          {left !== null && left > 0 ? <i data-left="" style={{ flexGrow: left / all }} /> : null}
        </div>
      ) : null}
      {plentyOf(bench, wallet) ? <p className="pl-note" data-plenty="" role="status">{o('planPlenty')}</p> : null}
      {unknown ? <p className="pl-fine" data-unknown="">{t(reserve ? 'reserveN' : 'unknownN', { count: unknown })}</p> : null}
      {wallet ? <Refusal error={wallet.error} /> : null}
    </section>
  );
}
