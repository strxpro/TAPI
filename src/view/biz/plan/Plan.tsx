/** Packages: three cards to choose from and one button that says what happens next. */
import { useState } from 'react';
import { data, useMutation, useProblem, useQuery } from '../../api';
import type { Period, PlanId, PlanLimits, PlanState } from '../../api/contract';
import { PLANS, PRICES, TRIAL } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Hold, Icon, say, Screen, Segments, TextButton, Wait } from '../../kit';
import { router, sheets, useVenueId } from '../../shell/app';
import { Trouble } from '../wyniki/Trouble';
import { copy } from './copy';
import { priceOf, priceWords, requestWords } from './price';
import './plan.css';

const ORDER: readonly PlanId[] = ['base', 'pro', 'vip'];

export default function Plan() {
  const t = useT(copy);
  const f = useFormat();
  const venueId = useVenueId();
  const plan = useQuery('biz.plan.get', { venueId: venueId ?? '' }, { enabled: venueId !== null });
  const state = plan.data;
  const [picked, setPicked] = useState<PlanId | null>(null);
  const [period, setPeriod] = useState<Period>('month');
  const asked = state?.request?.status === 'open' ? state.request : null;
  // PRO first when there is nothing yet: BASE is what they already have.
  const open = picked ?? asked?.plan ?? (!state || state.plan === 'base' ? 'pro' : state.plan);
  const badge = !state ? '' : state.by === 'trial' && state.until ? `PRO ${t('until', { date: f.date(state.until, 'short') })}` : state.trialAvailable ? t('trialBadge', { days: TRIAL.days }) : t('yourPlan', { plan: state.plan.toUpperCase() });
  const saving = state ? state.proMonthGrosze * 12 - PRICES.pro.year : 0;
  return (
    <Screen scroll left={badge ? <span className="bp-badge"><i />{badge}</span> : undefined} onClose={() => router.back()}
      footer={state && venueId && !asked ? <Next venueId={venueId} state={state} open={open} period={open === 'vip' ? 'month' : period} /> : undefined}>
      <header className="bp-head"><h1>{t('headline')}</h1><p>{t(state?.trialAvailable ? 'leadTrial' : 'lead', { days: TRIAL.days })}</p></header>
      {plan.status === 'error' ? <Trouble error={plan.error} onAgain={plan.refetch} />
        : state && venueId ? (
          <>
            {asked ? <Asked venueId={venueId} state={state} /> : null}
            <Segments label={t('period')} value={period} onChange={setPeriod} options={[{ id: 'month', name: t('month') }, { id: 'year', name: t('year') }]} />
            {saving > 0 ? <p className="bp-saving"><Icon name="arrow" size={13} weight={2.4} />{t('saving', { price: f.money(saving) })}</p> : null}
            {ORDER.map((id, i) => <Card key={id} id={id} turn={i} state={state} on={id === open} period={id === 'vip' ? 'month' : period} saving={saving} onPick={() => { feel('zatrzask'); setPicked(id); }} />)}
          </>
        )
        : <Wait blocks={[0.5, 2, 3]} />}
    </Screen>
  );
}

/** What the plan gives, put together from the same numbers the server decides by. */
function gives(t: ReturnType<typeof useT<(typeof copy)['pl']>>, limits: PlanLimits, used: PlanState['used'] | null): [string, string][] {
  const amount = (max: number, have: number | undefined) => (max === 0 ? t('none') : have === undefined ? String(max) : t('of', { used: have, max }));
  return [
    [t('offers'), amount(limits.activeOffers, used?.activeOffers)],
    ...(limits.liveStories ? [[t('stories'), amount(limits.liveStories, used?.liveStories)] as [string, string]] : []),
    ...(limits.upcomingEvents ? [[t('events'), amount(limits.upcomingEvents, used?.upcomingEvents)] as [string, string]] : []),
    [t('photos'), amount(limits.photos, used?.photos)],
    [t('team'), amount(limits.team, used?.team)],
    ...(limits.bookings ? [[t('bookings'), t('bookingsOn')] as [string, string]] : []),
    [t('results'), t('days', { count: limits.resultsDays })],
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
    <section className="bp-card k-rise" style={{ '--turn': turn } as object} role="group" aria-label={name} data-on={on || undefined}>
      <button type="button" className="bp-pick" data-press="" aria-pressed={on} aria-label={`${name}, ${priceWords(t, f, price, period)}`} onClick={onPick} />
      <div className="bp-top">
        <div>
          <h2>{name}{mine ? <span className="k-tag">{t(state.by === 'trial' ? 'trialNow' : 'now')}</span> : null}</h2>
          <p>{words.plan[id].line}</p>
        </div>
        <div className="bp-price">
          {founder ? <s>{f.money(PRICES.pro.month)}</s> : null}
          <b key={price} className="k-quick">{f.money(price)}</b>
          <small>{id === 'base' ? t('forever') : t(period === 'year' ? 'yearly' : 'monthly')}</small>
        </div>
        <span className="k-tick" data-on={on ? '' : undefined}>{on ? <Icon name="check" size={13} weight={3} /> : null}</span>
      </div>
      {id === 'pro' && period === 'year' && saving > 0 ? <span className="bp-tag">{t('savingTag', { price: f.money(saving) })}</span> : null}
      <ul>
        {gives(t, mine ? state.limits : PLANS[id], mine ? state.used : null).map(([what, value]) => <li key={what}><Icon name="check" size={13} weight={2.4} /><span>{what}</span> <b>{value}</b></li>)}
      </ul>
      {founder ? <p className="bp-founder">{t('founder', { price: f.money(PRICES.founder.month), months: PRICES.founder.months, then: f.money(PRICES.pro.month), count: state.founderPlaces })}</p> : null}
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
        <TextButton onPress={() => void sheets.ask('plan-request', { plan: 'pro', period })}>{t('askNow')}</TextButton>
      </div>
    );
  }
  return (
    <div className="bp-next">
      <Button arrow onPress={() => void sheets.ask('plan-request', { plan: open, period })}>{mine && state.by === 'paid' ? t('askMore') : words.buttons.requestPlan}</Button>
      <p>{refused ? `${t('refused', { plan: refused.plan.toUpperCase() })}${refused.reason ? `. ${refused.reason}` : ''}` : state.by !== 'free' && until ? t(state.by === 'trial' ? 'afterTrial' : 'paidUntil', { date: until }) : t('noCard')}</p>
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
      <Button size="small" look="quiet" busy={cancel.busy} onPress={() => void cancel.run({ venueId, requestId: request.id })}>{t('withdraw')}</Button>
    </section>
  );
}
