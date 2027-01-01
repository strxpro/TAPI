/** The plan of the venue: a clock with three colours to roll the ball over, the days that are left, what it holds in the owner's own numbers, one button that says what happens next, and every invoice. */
import { useRef, useState, type CSSProperties } from 'react';
import { data, useMutation, usePages, useProblem, useQuery } from '../../api';
import type { InvoiceRow, Period, PlanId, PlanState } from '../../api/contract';
import { PRICES, TRIAL } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Hold, say, Segments, SwitchRow, TextButton, Wait } from '../../kit';
import { calm } from '../../motion';
import { router, sheets, useScroll, useVenueId } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { HUE, Part, Sun, Way } from '../dzis/Sun';
import { Trouble } from '../wyniki/Trouble';
import { copy } from './copy';
import { Days } from './Days';
import { Dial, ORDER } from './Dial';
import { PLAN_HUE } from './left';
import { Places } from './Places';
import { priceOf, priceWords, requestWords } from './price';
import './plan.css';

interface Flood { id: number; plan: PlanId; x: number; y: number }

export default function Plan({ entryKey }: ScreenProps<'biz.plan'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const venueId = useVenueId();
  const plan = useQuery('biz.plan.get', { venueId: venueId ?? '' }, { enabled: venueId !== null });
  const state = plan.data;
  const [picked, setPicked] = useState<PlanId | null>(null);
  const [period, setPeriod] = useState<Period>('month');
  /** The colour that lies on the screen, and those that are still pouring over it. */
  const [ground, setGround] = useState<PlanId | null>(null);
  const [floods, setFloods] = useState<Flood[]>([]);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const asked = state?.request?.status === 'open' ? state.request : null;
  const open = picked ?? state?.plan ?? 'base';
  const head = { name: t('title'), quiet: true, plate: 'still', className: 'bp', onClose: () => router.back(), scrollRef: box } as const;
  if (plan.status === 'error') return <Sun {...head} top={<Trouble error={plan.error} onAgain={plan.refetch} />} />;
  if (!state || !venueId) return <Sun {...head} hue={210} top={<Wait blocks={[3, 1, 2]} />} />;

  const pick = (next: PlanId, from: { x: number; y: number }) => {
    if (next === open) return;
    setPicked(next);
    if (calm()) return setGround(next);
    const frame = box.current?.closest('.su')?.getBoundingClientRect();
    setFloods((now) => [...now.slice(-2), { id: (now.at(-1)?.id ?? 0) + 1, plan: next, x: from.x - (frame?.left ?? 0), y: from.y - (frame?.top ?? 0) }]);
  };
  /** The button under a free plan rolls the ball by itself. */
  const see = (next: PlanId) => {
    const ball = box.current?.querySelector('.bp-ball')?.getBoundingClientRect();
    feel('zatrzask');
    pick(next, { x: (ball?.left ?? 0) + (ball?.width ?? 0) / 2, y: (ball?.top ?? 0) + (ball?.height ?? 0) / 2 });
  };
  const poured = ({ id, plan: next }: Flood) => {
    setGround(next);
    setFloods((now) => now.filter((flood) => flood.id > id));
  };
  const mine = open === state.plan;
  const paid = period === 'year' && open === 'pro' ? 'year' : 'month';
  const price = priceOf(open, paid, state.proMonthGrosze) ?? 0;
  const saving = state.proMonthGrosze * 12 - PRICES.pro.year;
  const founder = open === 'pro' && paid === 'month' && state.proMonthGrosze < PRICES.pro.month;
  const day = state.until ? f.date(state.until, 'short') : '';
  return (
    <Sun
      {...head}
      hue={PLAN_HUE[ground ?? open]}
      help="biz.plan"
      footer={asked || (open === 'base' && !mine) ? undefined : <Next venueId={venueId} state={state} open={open} period={paid} onSee={see} />}
      behind={floods.map((flood) => <i key={flood.id} className="bp-flood" aria-hidden="true" {...barwa(PLAN_HUE[flood.plan])} style={{ '--x': `${flood.x}px`, '--y': `${flood.y}px` } as CSSProperties} onAnimationEnd={() => poured(flood)} />)}
      top={
        <div className="bp-top" role="group" aria-label={open.toUpperCase()}>
          <Dial value={open} onChange={pick} label={t('plans')} names={Object.fromEntries(ORDER.map((id) => [id, `${id.toUpperCase()}, ${id === 'base' ? t('forever') : priceWords(t, f, priceOf(id, id === 'pro' ? period : 'month', state.proMonthGrosze) ?? 0, id === 'pro' ? period : 'month')}`])) as Record<PlanId, string>}>
            <h2 key={open}>{open.toUpperCase()}</h2>
            <p key={`${open}${price}`}><b>{f.money(price)}</b> {open === 'base' ? t('forever') : t(paid === 'year' ? 'aYear' : 'monthly')}<small>{paid === 'year' ? t('aMonth', { price: f.money(Math.round(price / 12)) }) : founder ? t('insteadOf', { price: f.money(PRICES.pro.month) }) : '\u00a0'}</small></p>
          </Dial>
          {asked ? <Asked venueId={venueId} state={state} /> : null}
          <div className="bp-about">
            {mine && state.until ? <Days state={state} /> : <p className="bp-say">{mine && state.trialAvailable ? t('nowFree', { days: TRIAL.days }) : words.plan[open].line}</p>}
            {mine && state.by === 'paid' && day ? <Renewal venueId={venueId} renew={state.renew !== false} date={day} /> : null}
            {open === 'pro' && !(mine && state.by === 'paid') ? <Segments label={t('period')} value={period} onChange={setPeriod} options={[{ id: 'month', name: t('month') }, { id: 'year', name: t('year') }]} /> : null}
            {paid === 'year' ? <p className="bp-line bp-deal">{saving > 0 ? <b>{t('savingTag', { price: f.money(saving) })}</b> : t('oneBill')}</p> : founder ? <p className="bp-line bp-deal">{t('founder', { price: f.money(PRICES.founder.month), months: PRICES.founder.months, then: f.money(PRICES.pro.month), count: state.founderPlaces })}</p> : null}
          </div>
          <Places state={state} plan={open} />
          {state.by === 'trial' && open !== 'base' ? <p className="bp-line">{t('paidOnly')}</p> : null}
          {asked || (open === 'pro' && state.trialAvailable) ? null : <p className="bp-line">{t(open !== 'base' ? 'noCard' : mine ? 'baseNow' : 'baseLater')}</p>}
        </div>
      }
    >
      <Bills venueId={venueId} />
    </Sun>
  );
}

/** „Nie przedłużaj”: nothing renews by itself, so it only tells us to leave the owner alone. */
function Renewal({ venueId, renew, date }: { venueId: string; renew: boolean; date: string }) {
  const t = useT(copy);
  const set = useMutation('biz.plan.setRenewal', { optimistic: (change, asked) => change('biz.plan.get', (now) => ({ ...now, renew: asked.renew })), onError: () => say(t('notSaved'), { urgent: true }) });
  return <div className="bp-renew"><SwitchRow icon="refresh" value={renew} disabled={set.busy} sub={t(renew ? 'renewOn' : 'renewOff', { date })} onChange={(next) => void set.run({ venueId, renew: next })}>{t('renew')}</SwitchRow></div>;
}

/** Everything we were asked an invoice for. */
function Bills({ venueId }: { venueId: string }) {
  const t = useT(copy);
  const f = useFormat();
  const all = usePages('biz.invoices.list', { venueId });
  const nameOf = ({ what }: InvoiceRow) => what.type === 'plan' ? `${what.plan.toUpperCase()}, ${t(what.period === 'year' ? 'yearly' : 'monthly')}` : t(what.type === 'stand' ? 'stands' : 'stickersOf', { count: what.quantity });
  const stateOf = (row: InvoiceRow) => row.paid ? t('billPaid') : t(`bill_${row.status}`);
  return (
    <Part title={t('bills')}>
      {all.status === 'loading' ? <Wait rows={2} /> : all.status === 'error' ? <Trouble error={all.error} onAgain={() => void all.refetch()} /> : all.data?.items.length ? (
        <ul className="bp-bills">
          {all.data.items.map((row) => (
            <li key={row.id}><span><b>{nameOf(row)}</b><small>{f.date(row.createdAt, 'short')}, {stateOf(row)}{row.reason ? `. ${row.reason}` : ''}</small></span><strong>{f.money(row.totalGrosze)}</strong></li>
          ))}
        </ul>
      ) : <p className="su-text">{t('billsNone')}</p>}
      {all.hasMore ? <Button look="soft" busy={all.loadingMore} onPress={() => void all.loadMore()}>{t('older')}</Button> : null}
      <Way icon="mail" hue={HUE.bookings} sub={t('dataSub')} onPress={() => sheets.open('invoice-data', {})}>{t('data')}</Way>
    </Part>
  );
}

/** What happens next with the chosen package. */
function Next({ venueId, state, open, period, onSee }: { venueId: string; state: PlanState; open: PlanId; period: Period; onSee(plan: PlanId): void }) {
  const t = useT(copy);
  const f = useFormat();
  const start = useMutation('biz.plan.startTrial', {
    onSuccess: ({ until }) => {
      feel('zgoda');
      if (until) say(t('trialDone', { date: f.date(until) }), { tone: 'yes' });
    },
  });
  const problem = useProblem(start.error, data.serverNow());
  const refused = state.request?.status === 'rejected' ? state.request : null;
  const mine = open === state.plan;

  if (open === 'base') return <div className="bp-next"><Button arrow onPress={() => onSee('pro')}>{t('seePro')}</Button></div>;
  if (open === 'pro' && state.trialAvailable) {
    return (
      <div className="bp-next">
        <Hold tone="active" height={58} pad="0 20px" label={t('trialSay', { days: TRIAL.days })} busy={start.busy} onDone={() => void start.run({ venueId })}><span className="b-hold">{t('trial', { days: TRIAL.days })}</span></Hold>
        <p role={problem ? 'alert' : undefined}>{problem ? problem.title : t('trialHold')}</p>
        <TextButton onPress={() => void sheets.ask('plan-request', { plan: 'pro', period })}>{t('askNow')}</TextButton>
      </div>
    );
  }
  return (
    <div className="bp-next">
      <Button arrow onPress={() => void sheets.ask('plan-request', { plan: open, period })}>{t(mine && state.by === 'paid' ? 'askMore' : 'askFor', { plan: open.toUpperCase(), price: f.money(priceOf(open, open === 'pro' ? period : 'month', state.proMonthGrosze) ?? 0) })}</Button>
      {refused ? <p>{`${t('refused', { plan: refused.plan.toUpperCase() })}${refused.reason ? `. ${refused.reason}` : ''}`}</p> : null}
    </div>
  );
}

/** A request is on its way: it is the only thing left to do here, or to take back. */
function Asked({ venueId, state }: { venueId: string; state: PlanState }) {
  const t = useT(copy);
  const f = useFormat();
  const request = state.request;
  const cancel = useMutation('biz.plan.cancelRequest', {
    onSuccess: () => {
      feel('cofnij');
      say(t('withdrawn'));
    },
  });
  const problem = useProblem(cancel.error, data.serverNow());
  if (!request) return null;
  return (
    <section className="bp-asked k-rise" role="group" aria-label={t('sent')}>
      <h2>{t('sent')}</h2>
      <p>{t('sentText', { plan: request.plan.toUpperCase(), price: requestWords(t, f, request), email: request.invoice.email })}</p>
      {problem ? <p role="alert">{problem.title}</p> : null}
      <Button size="small" busy={cancel.busy} onPress={() => void cancel.run({ venueId, requestId: request.id })}>{t('withdraw')}</Button>
    </section>
  );
}
