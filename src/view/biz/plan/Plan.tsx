/** Packages: what works now, three fields of colour to choose from, one button that says what happens next, and every invoice. */
import { useRef, useState } from 'react';
import { data, useMutation, usePages, useProblem, useQuery } from '../../api';
import type { InvoiceRow, Period, PlanId, PlanLimits, PlanState } from '../../api/contract';
import { PLANS, PRICES, STICKER_ORDER, TRIAL } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Hold, Icon, say, Segments, SwitchRow, TextButton, Wait } from '../../kit';
import { router, sheets, useScroll, useVenueId } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { HUE, Part, Sun, Way } from '../dzis/Sun';
import { Trouble } from '../wyniki/Trouble';
import { copy } from './copy';
import { priceOf, priceWords, requestWords } from './price';
import './plan.css';

const ORDER: readonly PlanId[] = ['base', 'pro', 'vip'];
const HUES: Record<PlanId, number> = { base: HUE.guests, pro: HUE.points, vip: HUE.reviews };

export default function Plan({ entryKey }: ScreenProps<'biz.plan'>) {
  const t = useT(copy);
  const f = useFormat();
  const venueId = useVenueId();
  const plan = useQuery('biz.plan.get', { venueId: venueId ?? '' }, { enabled: venueId !== null });
  const state = plan.data;
  const [picked, setPicked] = useState<PlanId | null>(null);
  const [period, setPeriod] = useState<Period>('month');
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const asked = state?.request?.status === 'open' ? state.request : null;
  // PRO first when there is nothing yet: BASE is what they already have.
  const open = picked ?? asked?.plan ?? (!state || state.plan === 'base' ? 'pro' : state.plan);
  const saving = state ? state.proMonthGrosze * 12 - PRICES.pro.year : 0;
  const head = { name: t('plans'), help: 'biz.plan', onClose: () => router.back(), scrollRef: box } as const;
  if (plan.status === 'error') return <Sun {...head} top={<Trouble error={plan.error} onAgain={plan.refetch} />} />;
  if (!state || !venueId) return <Sun {...head} top={<Wait blocks={[1.6, 2, 3]} />} />;
  const day = state.until ? f.date(state.until, 'short') : '';
  return (
    <Sun
      {...head}
      footer={asked ? undefined : <Next venueId={venueId} state={state} open={open} period={open === 'vip' ? 'month' : period} />}
      top={
        <div className="bp-now">
          <b>{state.plan.toUpperCase()}</b>
          <p>{state.by === 'trial' && day ? t('nowTrial', { date: day }) : state.by === 'paid' && day ? t(state.renew === false ? 'nowEnds' : 'nowPaid', { date: day }) : state.trialAvailable ? t('nowFree', { days: TRIAL.days }) : t('baseNow')}</p>
          {state.by === 'paid' ? <Renewal venueId={venueId} renew={state.renew !== false} date={day} /> : null}
        </div>
      }
    >
      {asked ? <Asked venueId={venueId} state={state} /> : null}
      <Part title={t('choose')}>
        <Segments label={t('period')} value={period} onChange={setPeriod} options={[{ id: 'month', name: t('month') }, { id: 'year', name: t('year') }]} />
        {ORDER.map((id, i) => <Card key={id} id={id} turn={i} state={state} on={id === open} period={id === 'vip' ? 'month' : period} saving={saving} onPick={() => { feel('zatrzask'); setPicked(id); }} />)}
      </Part>
      <Bills venueId={venueId} />
    </Sun>
  );
}

/** „Nie przedłużaj”: nothing renews by itself, so it only tells us to leave the owner alone. */
function Renewal({ venueId, renew, date }: { venueId: string; renew: boolean; date: string }) {
  const t = useT(copy);
  const set = useMutation('biz.plan.setRenewal', { optimistic: (change, asked) => change('biz.plan.get', (now) => ({ ...now, renew: asked.renew })), onError: () => say(t('notSaved'), { urgent: true }) });
  return <div className="su-card bp-renew"><SwitchRow icon="refresh" value={renew} disabled={set.busy} sub={t(renew ? 'renewOn' : 'renewOff', { date })} onChange={(next) => void set.run({ venueId, renew: next })}>{t('renew')}</SwitchRow></div>;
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

/** What the plan gives, put together from the same numbers the server decides by. */
function gives(t: ReturnType<typeof useT<(typeof copy)['pl']>>, f: ReturnType<typeof useFormat>, id: PlanId, limits: PlanLimits, used: PlanState['used'] | null): [string, string][] {
  const amount = (max: number, have: number | undefined) => (max === 0 ? t('none') : have === undefined ? String(max) : t('of', { used: have, max }));
  return [
    [t('offers'), amount(limits.activeOffers, used?.activeOffers)],
    ...(limits.liveStories ? [[t('stories'), amount(limits.liveStories, used?.liveStories)] as [string, string]] : []),
    ...(limits.liveStories ? [[t('insta'), t('yes')] as [string, string]] : []),
    ...(limits.upcomingEvents ? [[t('events'), amount(limits.upcomingEvents, used?.upcomingEvents)] as [string, string]] : []),
    [t('photos'), amount(limits.photos, used?.photos)],
    [t('team'), amount(limits.team, used?.team)],
    ...(limits.bookings ? [[t('bookings'), t('bookingsOn')] as [string, string]] : []),
    [t('results'), t('days', { count: limits.resultsDays })],
    [t('standOne'), f.money(Math.round((PRICES.stand.one * (100 - PRICES.standOffPercent[id])) / 100))],
    [t('stickersMore', { count: STICKER_ORDER.step }), f.money(PRICES.stickers.ten[id])],
    ...(limits.sponsored ? [[t('ad'), t('adOn')] as [string, string]] : []),
  ];
}

function Card({ id, turn, state, on, period, saving, onPick }: { id: PlanId; turn: number; state: PlanState; on: boolean; period: Period; saving: number; onPick(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const name = id.toUpperCase();
  const mine = id === state.plan;
  const price = priceOf(id, period, state.proMonthGrosze) ?? 0;
  const founder = id === 'pro' && period === 'month' && state.proMonthGrosze < PRICES.pro.month;
  return (
    <section className="bp-card k-rise" style={{ '--turn': turn } as object} role="group" aria-label={name} data-on={on || undefined} {...barwa(HUES[id])}>
      <button type="button" className="bp-pick" data-press="" aria-pressed={on} aria-label={`${name}, ${priceWords(t, f, price, period)}`} onPointerDown={() => feel('dotyk')} onClick={onPick} />
      <div className="bp-top">
        <h2>{name}</h2>
        {mine ? <span className="bp-tag">{t(state.by === 'trial' ? 'trialNow' : 'now')}</span> : id === 'pro' && state.plan === 'base' ? <span className="bp-tag">{t('startHere')}</span> : null}
      </div>
      <div className="bp-price">
        <b key={price} className="k-quick">{f.money(price)}</b>
        <span>{founder ? <s>{f.money(PRICES.pro.month)}</s> : null}{id === 'base' ? t('forever') : t(period === 'year' ? 'yearly' : 'monthly')}</span>
      </div>
      <p className="bp-line">{words.plan[id].line}</p>
      {id === 'pro' && period === 'year' && saving > 0 ? <p className="bp-line"><b>{t('savingTag', { price: f.money(saving) })}</b></p> : null}
      <div className="bp-more" data-open={on || undefined} aria-hidden={!on}>
        <div>
          <ul>
            {gives(t, f, id, mine ? state.limits : PLANS[id], mine ? state.used : null).map(([what, value]) => <li key={what}><Icon name="check" size={17} weight={3} /><span>{what}</span> <b>{value}</b></li>)}
          </ul>
          {founder ? <p className="bp-line">{t('founder', { price: f.money(PRICES.founder.month), months: PRICES.founder.months, then: f.money(PRICES.pro.month), count: state.founderPlaces })}</p> : null}
          {id !== 'base' ? <p className="bp-line">{t('paidOnly')}</p> : null}
        </div>
      </div>
    </section>
  );
}

/** What happens next with the chosen package. */
function Next({ venueId, state, open, period }: { venueId: string; state: PlanState; open: PlanId; period: Period }) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const start = useMutation('biz.plan.startTrial', {
    onSuccess: ({ until }) => {
      feel('zgoda');
      if (until) say(t('trialDone', { date: f.date(until) }), { tone: 'yes' });
    },
  });
  const problem = useProblem(start.error, data.serverNow());
  const refused = state.request?.status === 'rejected' ? state.request : null;
  const mine = open === state.plan;
  const until = state.until ? f.date(state.until) : '';

  if (open === 'base') {
    return (
      <div className="bp-next">
        <Button onPress={() => router.back()}>{t(mine ? 'stay' : 'later')}</Button>
        <p>{mine ? t('baseNow') : t('baseLater')}</p>
      </div>
    );
  }
  if (open === 'pro' && state.trialAvailable) {
    return (
      <div className="bp-next">
        <Hold height={58} pad="0 20px" label={t('trialSay', { days: TRIAL.days })} busy={start.busy} onDone={() => void start.run({ venueId })}><span className="b-hold">{t('trial', { days: TRIAL.days })}</span></Hold>
        <p role={problem ? 'alert' : undefined}>{problem ? problem.title : t('trialHold')}</p>
        <div className="bp-both"><TextButton onPress={() => void sheets.ask('plan-request', { plan: 'pro', period })}>{t('askNow')}</TextButton><TextButton onPress={() => router.back()}>{t('later')}</TextButton></div>
      </div>
    );
  }
  return (
    <div className="bp-next">
      <Button arrow onPress={() => void sheets.ask('plan-request', { plan: open, period })}>{mine && state.by === 'paid' ? t('askMore') : words.buttons.requestPlan}</Button>
      <p>{refused ? `${t('refused', { plan: refused.plan.toUpperCase() })}${refused.reason ? `. ${refused.reason}` : ''}` : state.by !== 'free' && until ? t(state.by === 'trial' ? 'afterTrial' : 'paidUntil', { date: until }) : t('noCard')}</p>
      {mine ? null : <TextButton onPress={() => router.back()}>{t('later')}</TextButton>}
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
