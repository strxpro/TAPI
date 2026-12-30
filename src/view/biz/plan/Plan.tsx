import { useState } from 'react';
import { data, useMutation, useProblem, useQuery } from '../../api';
import type { Period, PlanId, PlanLimits, PlanState } from '../../api/contract';
import { PLANS, PRICES, TRIAL } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Button, Choice, feel, Hold, Pair, say, Screen, Stack, Text, TextButton, Wait, Word, type Tone } from '../../kit';
import { router, sheets, useVenueId } from '../../shell/app';
import { useLetters } from '../dzis/short';
import { useRoom } from '../wyniki/room';
import { Trouble } from '../wyniki/Trouble';
import { copy } from './copy';
import { priceOf, priceWords, requestWords } from './price';

const ORDER: readonly PlanId[] = ['base', 'pro', 'vip'];
const TONES: Record<PlanId, Tone> = { base: 'card', pro: 'number', vip: 'open' };

export default function Plan() {
  const t = useT(copy);
  const venueId = useVenueId();
  const plan = useQuery('biz.plan.get', { venueId: venueId ?? '' }, { enabled: venueId !== null });
  // On a small phone the blocks keep their size and the screen scrolls: letters come before fitting.
  const room = useRoom();
  const letters = useLetters();
  const short = room(844) / letters < 760;
  return (
    <Screen scroll={short} left={<h1 className="k-text k-sub">{t('title')}</h1>} onClose={() => router.back()}>
      {plan.status === 'error' ? <Trouble error={plan.error} onAgain={plan.refetch} {...(short && { height: 460 })} />
        : plan.data && venueId ? <Plans venueId={venueId} state={plan.data} {...(short && { height: 690 * letters })} />
        : <Wait blocks={[0.45, 2.4, 0.45, 0.8]} {...(short && { height: 690 * letters })} />}
    </Screen>
  );
}

function Plans({ venueId, state, height }: { venueId: string; state: PlanState; height?: number }) {
  const t = useT(copy);
  const f = useFormat();
  const [picked, setPicked] = useState<PlanId | null>(null);
  const [period, setPeriod] = useState<Period>('month');
  const asked = state.request?.status === 'open' ? state.request : null;
  // PRO first when there is nothing yet: BASE is what they already see in every other place.
  const open = picked ?? asked?.plan ?? (state.plan === 'base' ? 'pro' : state.plan);
  const now = open === 'vip' ? 'month' : period;
  const price = priceOf(open, now, state.proMonthGrosze);

  return (
    <Stack {...(height !== undefined && { height })}>
      {ORDER.map((id) => (id === open ? (
        <Block key={id} tone={TONES[id]} grow={5} tempo="choose" pad="18px 20px 18px" role="group" label={id.toUpperCase()}>
          <Opened id={id} state={state} price={price === null ? '' : priceWords(t, f, price, now)} period={now} />
        </Block>
      ) : (
        <Block key={id} tone={TONES[id]} grow={0.72} tempo="choose" pad="12px 20px" label={`${id.toUpperCase()}, ${priceWords(t, f, priceOf(id, 'month', state.proMonthGrosze) ?? 0, 'month')}`} onPress={() => { feel('zatrzask'); setPicked(id); }}>
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 16, minHeight: 0 }}>
            <Word align="start" valign="middle" max={100} style={{ alignSelf: 'stretch' }}>{id.toUpperCase()}</Word>
            <Text kind="small" align="end">{id === state.plan ? t(state.by === 'trial' ? 'trialNow' : 'now') : f.money(priceOf(id, 'month', state.proMonthGrosze) ?? 0)}</Text>
          </div>
        </Block>
      )))}
      {asked ? <Asked venueId={venueId} state={state} /> : <Next venueId={venueId} state={state} open={open} period={now} setPeriod={setPeriod} />}
    </Stack>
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

function Opened({ id, state, price, period }: { id: PlanId; state: PlanState; price: string; period: Period }) {
  const t = useT(copy);
  const f = useFormat();
  const mine = id === state.plan;
  const trial = mine && state.by === 'trial' && state.until !== null;
  const left = trial && state.until ? Math.max(0, Math.ceil((Date.parse(state.until) - data.serverNow()) / 86_400_000)) : 0;
  const founder = id === 'pro' && period === 'month' && state.proMonthGrosze < PRICES.pro.month && !trial;
  return (
    <>
      <Pair kind="small"><span>{trial ? t('trialNow') : mine ? t('now') : price}</span><span>{trial ? `PRO ${t('until', { date: f.date(state.until ?? '', 'short') })}` : mine ? price : ''}</span></Pair>
      <Word valign="middle" lines={1} heading={2} label={trial ? t('leftSay', { left: t('left', { count: left }) }) : id.toUpperCase()} style={{ margin: '8px 0' }}>{trial ? t('left', { count: left }) : id.toUpperCase()}</Word>
      {trial ? <Left days={left} /> : null}
      <div style={{ display: 'grid', gap: 5, margin: '6px 0 0' }}>
        {gives(t, mine ? state.limits : PLANS[id], mine ? state.used : null).map(([name, value]) => <Pair key={name} kind="small"><span style={{ flex: 'none' }}>{name}</span><span style={{ flex: '0 1 auto' }}>{value}</span></Pair>)}
      </div>
      {founder ? <Text kind="note" style={{ marginTop: 10 }}>{t('founder', { price: f.money(PRICES.founder.month), months: PRICES.founder.months, then: f.money(PRICES.pro.month), count: state.founderPlaces })}</Text> : null}
    </>
  );
}

/** Thirty small blocks, one for each day of the trial. */
function Left({ days }: { days: number }) {
  return (
    <div aria-hidden="true" style={{ display: 'flex', gap: 3, height: 18, margin: '0 0 8px' }}>
      {Array.from({ length: TRIAL.days }, (_, i) => <span key={i} data-tone={i < days ? 'flip' : 'tint'} style={{ flex: 1, borderRadius: 4 }} />)}
    </div>
  );
}

function Next({ venueId, state, open, period, setPeriod }: { venueId: string; state: PlanState; open: PlanId; period: Period; setPeriod(period: Period): void }) {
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
    return <Text kind="small" style={{ padding: '12px 18px 8px' }}>{mine ? t('baseNow') : t('baseLater')}</Text>;
  }
  if (open === 'pro' && state.trialAvailable) {
    return (
      <Stack grow={2} gap={0}>
        <Hold tone="yes" label={t('trialSay', { days: TRIAL.days })} busy={start.busy} onDone={() => void start.run({ venueId })} pad="16px 22px 18px">
          <Word valign="middle" lines={1}>{t('trial', { days: TRIAL.days })}</Word>
          <Text style={{ marginTop: 8 }}>{t('trialHold')}</Text>
        </Hold>
        <div className="k-text k-small" role={problem ? 'alert' : undefined} style={{ flex: 'none', textAlign: 'center', padding: '4px 12px 0' }}>
          {problem ? problem.title : <TextButton onPress={() => void sheets.ask('plan-request', { plan: 'pro', period })}>{t('askNow')}</TextButton>}
        </div>
      </Stack>
    );
  }
  return (
    <div style={{ flex: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--gap)' }}>
      {refused || (mine && state.by !== 'free') ? (
        <Text kind="small" style={{ padding: '10px 18px 8px' }}>
          {refused ? `${t('refused', { plan: refused.plan.toUpperCase() })}${refused.reason ? `. ${refused.reason}` : ''}` : t(state.by === 'trial' ? 'afterTrial' : 'paidUntil', { date: until })}
        </Text>
      ) : null}
      {open === 'pro' ? <Choice label={t('period')} value={period} onChange={setPeriod} height={60} options={[{ id: 'month', name: t('month') }, { id: 'year', name: t('year') }]} /> : null}
      <Button tone="yes" onPress={() => void sheets.ask('plan-request', { plan: open, period })}>{mine && state.by === 'paid' ? t('askMore') : words.buttons.requestPlan}</Button>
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
    <Block tone="yes" grow={2.7} pad="16px 20px 10px" role="group">
      <Word lines={1} valign="middle" heading={2}>{t('sent')}</Word>
      <Text kind="small" style={{ margin: '8px 0 10px' }}>{t('sentText', { plan: request.plan.toUpperCase(), price: requestWords(t, f, request), email: request.invoice.email })}</Text>
      {problem ? <Text kind="note">{problem.title}</Text> : null}
      <Button size="small" tone="tint" busy={cancel.busy} onPress={() => void cancel.run({ venueId, requestId: request.id })}>{t('withdraw')}</Button>
    </Block>
  );
}
