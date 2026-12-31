/**
 * Where the money of a plan goes: a field for every stop, as wide as what it costs, in the colour of the place, and what is left.
 * The knob beside it is alive: another sum lays the plan again, and „Cofnij” brings back what somebody has moved by hand.
 */
import { useEffect, useRef, useState } from 'react';
import { currencyIn, data, useTown, type ApiError } from '../../api';
import type { PlanDraft, PlanRequest } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Chip, Count, feel, say } from '../../kit';
import { barwa } from '../../theme';
import { Refusal } from '../ekipa/parts';
import { Knob } from '../miasto/Knob';
import { draftOf, perPerson, stepOf, SUMS, turned, type Money } from './asked';
import type { Bench } from './bench';
import { copy } from './copy';
import { lengthOf, peopleOf, signOf } from './days';
import { keepMoney, readMoney } from './money';

/** A day of a trip has a colour of its own, in the bar and on its tab. */
export const DAY_HUES = [37, 293, 91, 350, 203, 125, 325, 262] as const;
export const dayHue = (day: number): number => DAY_HUES[day % DAY_HUES.length]!;
const WAIT_MS = 220;

export interface Wallet {
  money: Money;
  busy: boolean;
  error: ApiError | null;
  turn(sum: number | null): void;
  each(each: boolean): void;
}

/** The sum on the knob, and the plan that follows it. */
export function useWallet(bench: Bench, asked: PlanRequest): Wallet {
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
    // An empty answer has nothing to hold on to: the wish itself stays, with the new sum.
    latest.current.put(laid.stops, {}, laid.stops.length ? laid.request : wish, laid.shorts);
    if (own.current === before) return;
    feel('klocek');
    if (byHand) say(t('laidAnew'), { undo: () => { nth.current++; latest.current.put(refs, stays, request); setMoney(money); } });
  };
  return {
    money, busy, error,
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

/** Without a wallet nothing can be turned: somebody else’s plan. */
export function Purse({ bench, wallet }: { bench: Bench; wallet?: Wallet | undefined }) {
  const t = useT(copy);
  const f = useFormat();
  const { draft, request } = bench;
  const currency = usePlanCurrency(draft);
  const people = peopleOf(request);
  const each = wallet?.money.each ?? true;
  const times = each ? 1 : people;
  const stops = bench.refs.length ? (draft?.stops ?? []) : [];
  const spent = stops.reduce((all, { costGrosze }) => all + (costGrosze ?? 0), 0) * times;
  const unknown = stops.filter(({ costGrosze }) => costGrosze === null).length;
  const whole = wallet ? (wallet.money.sum === null ? null : wallet.money.sum * 100) : request.budgetGrosze === null ? null : request.budgetGrosze * times;
  const left = whole === null ? null : whole - spent;
  const over = left !== null && left <= -100;
  const all = Math.max(spent, whole ?? 0) || 1;
  const long = lengthOf(request) > 1;
  const cash = (grosze: number) => f.money(Math.round(grosze / 100) * 100, { currency });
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
          <p className="pl-spent"><small>{t(unknown ? 'spendAtLeast' : 'spend')}</small><b><Count value={spent} format={cash} /></b></p>
          {left === null ? null : <p className="pl-rest" role="status">{Math.abs(left) < 100 ? t('exact') : t(over ? 'over' : 'left', { money: cash(Math.abs(left)) })}</p>}
          {wallet && people > 1 ? (
            <div className="pl-each" role="group" aria-label={t('budgetLabel')}>
              <Chip on={each} onPress={() => wallet.each(true)}>{t('perPerson')}</Chip>
              <Chip on={!each} onPress={() => wallet.each(false)}>{t('perAll')}</Chip>
            </div>
          ) : null}
        </div>
      </div>
      <div className="pl-bar" role="img" aria-label={[...paid.map(({ name, grosze }) => `${name}: ${cash(grosze)}`), left !== null && left > 0 ? t('left', { money: cash(left) }) : null].filter(Boolean).join(', ')}>
        {paid.map(({ key, hue, grosze }, i) => (
          <i key={key} {...barwa(hue)} style={{ flexGrow: grosze / all, '--i': i } as React.CSSProperties}>{grosze / all > 0.15 ? <span>{cash(grosze)}</span> : null}</i>
        ))}
        {left !== null && left > 0 ? <i data-left="" style={{ flexGrow: left / all }} /> : null}
      </div>
      {unknown ? <p className="pl-fine">{t('unknownN', { count: unknown })}</p> : null}
      {wallet ? <Refusal error={wallet.error} /> : null}
    </section>
  );
}
