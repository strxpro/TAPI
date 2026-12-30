import { useRef, useState } from 'react';
import { data, usePages, useQuery } from '../../api';
import type { AdminBusiness, AdminVenueRow } from '../../api/contract';
import { PRICES } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Bars, Block, Count, Item, Line, List, Pair, Screen, Text, TextButton, Wait, Word, type Tone } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Trouble, useWords } from '../ludzie/shared';
import { CallButton } from './CallBlock';
import { copy } from './copy';
import { Glass } from './Glass';
import type { VenueSet } from './index';
import { useTrials } from './trials';

const DAY = 86_400_000;

export default function Business({ entryKey, active }: ScreenProps<'admin.business'>) {
  const query = useQuery('admin.business.get', {}, { enabled: active });
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  if (query.status === 'loading') return <Screen><Wait blocks={[2.2, [1, 2, 4], 1.3, [1, 1]]} /></Screen>;
  if (query.status === 'error') return <Screen><Trouble error={query.error} onAgain={query.refetch} /></Screen>;
  return <Screen scroll scrollRef={box}><Numbers business={query.data} /></Screen>;
}

function Numbers({ business }: { business: AdminBusiness }) {
  const t = useT(copy);
  const f = useFormat();
  const { mrrGrosze, goal, guests, taps, coupons30, stands, venues } = business;
  const part = goal.mrrGrosze > 0 ? mrrGrosze / goal.mrrGrosze : 0;

  return (
    <>
      <Block tone="number" height={330} pad={0} morph="biz-goal" label={t('goalLabel', { money: f.money(mrrGrosze), goal: f.money(goal.mrrGrosze) })} onPress={(press) => router.push('admin.goal', {}, press)}>
        <Glass share={part}>
          <Pair><span>{t('monthly')}</span><span>{goal.mrrGrosze > 0 ? t('ofGoal', { percent: f.percent(part) }) : t('noGoal')}</span></Pair>
          <Count value={mrrGrosze} valign="middle" align="middle" format={(grosze) => f.money(Math.round(grosze / 100) * 100)} />
        </Glass>
      </Block>
      <Shares venues={venues} />
      <Quiet />
      <Endings business={business} />
      <Months months={business.months} />
      <Line height={196}>
        <Block tone="card" shape="round" grow={1.1} pad="9% 10%" label={t('guestsLabel', { count: guests.active30 })} onPress={() => router.select('admin.people')}>
          <Text kind="small">{t('guests')}</Text>
          <Word align="middle" valign="middle" lines={1} style={{ margin: '8px 0' }}>{f.number(guests.active30)}</Word>
          <Text kind="note">{t('active')}</Text>
        </Block>
        <Block tone="open" pad="18px 18px 16px" morph="biz-stands" label={`${t('stands')}: ${t('standsOut', { count: stands.shipped + stands.delivered })}`} onPress={(press) => router.push('admin.stands', {}, press)}>
          <Text kind="small">{t('stands')}</Text>
          <Word valign="middle" lines={1} style={{ margin: '10px 0 8px' }}>{stands.shipped + stands.delivered}</Word>
          <Text kind="note">{stands.requested + stands.accepted ? t('standsWait', { count: stands.requested + stands.accepted }) : t('standsOut', { count: stands.shipped + stands.delivered })}</Text>
        </Block>
      </Line>
      <List label={t('taps')}>
        <Item end={f.number(guests.twoPlaces30)}>{t('twoPlaces')}</Item>
        <Item sub={t('today', { count: taps.today, week: f.number(taps.week) })}>{t('taps')}</Item>
        <Item sub={t('couponsText', { used: f.number(coupons30.used), claimed: f.number(coupons30.claimed) })}>{t('coupons')}</Item>
        <Item sub={f.money(PRICES.founder.month)} end={f.number(venues.founderPlaces)}>{t('places')}</Item>
      </List>
      <Line height={104}>
        <Block tone="active" grow={1.25} pad={18} morph="biz-log" onPress={(press) => router.push('admin.audit', {}, press)}><Word valign="middle">{t('log')}</Word></Block>
        <Block grow={1} pad={18} morph="biz-flags" onPress={(press) => router.push('admin.flags', {}, press)}><Word valign="middle">{t('flags')}</Word></Block>
      </Line>
      <Line height={104}>
        <Block pad={18} morph="biz-spots" onPress={(press) => router.push('admin.spots', {}, press)}><Word valign="middle">{t('spots')}</Word></Block>
        <Block tone="card" grow={1.35} pad={18} morph="biz-events" onPress={(press) => router.push('admin.events', {}, press)}><Word valign="middle">{t('events')}</Word></Block>
      </Line>
    </>
  );
}

/** One width shared in true proportions. A share too thin for a finger keeps 48 px and the others pay for it. */
function Shares({ venues }: { venues: AdminBusiness['venues'] }) {
  const t = useT(copy);
  const f = useFormat();
  const parts: { which: Exclude<VenueSet, 'quiet'>; count: number; tone: Tone }[] = [
    { which: 'paying', count: venues.paying, tone: 'yes' },
    { which: 'trial', count: venues.trial, tone: 'open' },
    { which: 'free', count: Math.max(0, venues.public - venues.paying - venues.trial), tone: 'block' },
  ];
  const some = parts.filter(({ count }) => count > 0);
  if (!some.length) return null;
  return (
    <div>
      <Line height={132} role="group" aria-label={t('shares')}>
        {some.map(({ which, count, tone }) => (
          <Block key={which} tone={tone} grow={count} pad="14px 9px" radius={30} morph={`biz-${which}`} style={{ minWidth: 48 }} label={t('shareLabel', { name: t(which), count: count })}
            onPress={(press) => router.push('admin.business-venues', { which }, press)}>
            <Word align="middle" valign="middle" lines={1} tall>{f.number(count)}</Word>
          </Block>
        ))}
      </Line>
      <div className="bz-parts k-text k-small" aria-hidden="true">{some.map(({ which, count }) => <span key={which}>{f.number(count)} {t(which)}</span>)}</div>
    </div>
  );
}

const daysSince = (at: string) => Math.max(1, Math.floor((data.serverNow() - Date.parse(at)) / DAY));

/** Whoever pays and has no guests leaves next: this is the call of the day. */
function Quiet() {
  const t = useT(copy);
  const quiet = usePages('admin.venues.list', { quiet: true, limit: 50 });
  const rows: AdminVenueRow[] = [...(quiet.data?.items ?? [])].sort((a, b) => ((a.lastTapAt ?? '') < (b.lastTapAt ?? '') ? -1 : 1));
  const [first] = rows;
  if (!first) return null;
  return (
    <Block tone="card" grow={0} pad="20px 14px 14px">
      <div style={{ padding: '0 8px' }}>
        <Pair kind="small">
          <span>{first.lastTapAt ? t('silent', { count: daysSince(first.lastTapAt) }) : t('silentAlways')}</span>
          {rows.length > 1 ? <TextButton onPress={() => router.push('admin.business-venues', { which: 'quiet' })}>{t('moreQuiet', { count: rows.length - 1 })}</TextButton> : null}
        </Pair>
        <Word height={86} style={{ margin: '2px 0 14px' }}>{first.name}</Word>
      </div>
      <CallButton venueId={first.id} name={first.name} />
    </Block>
  );
}

function Endings({ business: { renewals } }: { business: AdminBusiness }) {
  const t = useT(copy);
  const f = useFormat();
  const words = useWords();
  const { rows: trials, probes } = useTrials();
  const now = data.serverNow();
  const soon = trials.filter(({ until }) => until !== null && Date.parse(until) < now + 10 * DAY);
  const rows = [
    ...renewals.map(({ venue, plan, until }) => ({ id: venue.id, name: venue.name, sub: t('planEnds', { plan: words.plan[plan].name }), until })),
    ...soon.map(({ venue, until }) => ({ id: venue.id, name: venue.name, sub: t('trialEnds'), until: until ?? '' })),
  ].sort((a, b) => (a.until < b.until ? -1 : 1));
  return (
    <>
      {probes}
      {rows.length ? (
        <List title={t('ends')} tone="open">
          {rows.map(({ id, name, sub, until }) => (
            <Item key={id} morph={`venue-${id}`} sub={sub} end={f.day(until, { now })} onPress={(press) => router.push('admin.venue', { venueId: id }, press)}>{name}</Item>
          ))}
        </List>
      ) : null}
    </>
  );
}

function Months({ months }: { months: AdminBusiness['months'] }) {
  const t = useT(copy);
  const f = useFormat();
  const [chosen, setChosen] = useState<string | null>(null);
  const month = months.find((one) => one.month === chosen) ?? months.at(-1);
  if (!month || months.every((one) => one.mrrGrosze === 0)) return null;
  const nameOf = (key: string, style: 'long' | 'short') => new Intl.DateTimeFormat(f.locale, { month: style, timeZone: 'UTC' }).format(new Date(`${key}-15T12:00:00Z`));
  return (
    <Block tone="number" grow={0} pad="20px 14px 14px">
      <div style={{ padding: '0 8px 14px' }}>
        <Pair><span>{nameOf(month.month, 'long')}</span><span>{f.money(month.mrrGrosze)}</span></Pair>
        <Pair kind="small"><span>{t('joined', { count: month.joined })}</span><span>{t('left', { count: month.left })}</span></Pair>
      </div>
      <Bars label={t('months')} height={170} value={month.month} onSelect={setChosen} format={(grosze) => f.number(grosze / 100, 0)}
        bars={months.map((one) => ({ id: one.month, name: nameOf(one.month, 'short').slice(0, 1), value: one.mrrGrosze, label: t('monthLabel', { month: nameOf(one.month, 'long'), money: f.money(one.mrrGrosze) }) }))} />
    </Block>
  );
}
