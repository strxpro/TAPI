import { useRef, useState } from 'react';
import { data, useQuery } from '../../api';
import type { AdminBusiness } from '../../api/contract';
import { PRICES } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Bars, Block, Count, feel, Item, Line, List, PageHead, Pair, Screen, SectionHead, Stat, Text, TextButton, Wait, Word } from '../../kit';
import { pressOf } from '../../kit/press';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Trouble, useWords } from '../ludzie/shared';
import { CallButton } from './CallBlock';
import { copy } from './copy';
import type { VenueSet } from './index';
import './biznes.css';

const DAY = 86_400_000;

export default function Business({ entryKey, active }: ScreenProps<'admin.business'>) {
  const query = useQuery('admin.business.get', {}, { enabled: active });
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  if (query.status === 'loading') return <Screen><Head /><Wait blocks={[1.8, 1.5, 1.3, [1, 1]]} /></Screen>;
  if (query.status === 'error') return <Screen><Head /><Trouble error={query.error} onAgain={query.refetch} height={330} /></Screen>;
  return <Screen scroll scrollRef={box}><Numbers business={query.data} /></Screen>;
}

function Numbers({ business }: { business: AdminBusiness }) {
  const t = useT(copy);
  const f = useFormat();
  const { mrrGrosze, goal, guests, taps, coupons30, stands, venues } = business;
  const sent = stands.shipped + stands.delivered;
  const part = goal.mrrGrosze > 0 ? mrrGrosze / goal.mrrGrosze : 0;

  return (
    <>
      <Head />
      <Block tone="yes" morph="biz-goal" className="bz-goal" label={t('goalLabel', { money: f.money(mrrGrosze), goal: f.money(goal.mrrGrosze) })} onPress={(press) => router.push('admin.goal', {}, press)}>
        <p className="k-eyebrow">{t('monthly')}</p>
        <Count value={mrrGrosze} format={(grosze) => f.money(Math.round(grosze / 100) * 100)} />
        <Meter share={part} />
        <Pair kind="small"><span>{goal.mrrGrosze > 0 ? t('ofGoal', { percent: f.percent(part) }) : t('noGoal')}</span>{goal.mrrGrosze > 0 ? <span>{f.money(goal.mrrGrosze)}</span> : null}</Pair>
      </Block>
      <Quiet rows={business.quietVenues} />
      <Endings business={business} />
      <Shares venues={venues} />
      <Line>
        <Stat icon="people" name={t('guests')} value={guests.active30} note={t('active')} label={t('guestsLabel', { count: guests.active30 })} onPress={() => router.select('admin.people')} />
        <Stat icon="tap" name={t('taps')} value={taps.today} note={t('todayWeek', { week: f.number(taps.week) })} />
      </Line>
      <Line>
        <Stat icon="ticket" name={t('coupons')} value={coupons30.used} note={t('couponsText', { claimed: f.number(coupons30.claimed) })} />
        <Stat icon="stand" name={t('stands')} value={sent} label={`${t('stands')}: ${t('standsOut', { count: sent })}`} onPress={(press) => router.push('admin.stands', {}, press)}
          note={stands.requested + stands.accepted ? t('standsWait', { count: stands.requested + stands.accepted }) : t('standsSent')} />
      </Line>
      <Months months={business.months} />
      <List label={t('taps')}>
        <Item end={f.number(guests.twoPlaces30)}>{t('twoPlaces')}</Item>
        <Item sub={f.money(PRICES.founder.month)} end={f.number(venues.founderPlaces)}>{t('places')}</Item>
      </List>
      {business.heardFrom?.length ? (
        <>
          <SectionHead>{t('heardFrom')}</SectionHead>
          <List label={t('heardFrom')}>{business.heardFrom.map(({ from, people }) => <Item key={from} end={f.number(people)}>{t(from)}</Item>)}</List>
        </>
      ) : null}
      <SectionHead>{t('rest')}</SectionHead>
      <List label={t('rest')}>
        <Item icon="calendar" sub={t('eventsText')} morph="biz-events" onPress={(press) => router.push('admin.events', {}, press)}>{t('events')}</Item>
        <Item icon="pin" sub={t('spotsText')} morph="biz-spots" onPress={(press) => router.push('admin.spots', {}, press)}>{t('spots')}</Item>
        <Item icon="gear" sub={t('flagsText')} morph="biz-flags" onPress={(press) => router.push('admin.flags', {}, press)}>{t('flags')}</Item>
        <Item icon="doc" sub={t('logText')} morph="biz-log" onPress={(press) => router.push('admin.audit', {}, press)}>{t('log')}</Item>
      </List>
    </>
  );
}

function Head() {
  const t = useT(copy);
  const f = useFormat();
  return <PageHead eyebrow={f.date(new Date(data.serverNow()).toISOString(), 'weekday')} title={t('title')} />;
}

/** How much of the goal is there. */
export function Meter({ share }: { share: number }) {
  return <i className="bz-meter" aria-hidden="true"><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, share)).toFixed(3)})` }} /></i>;
}

/** One bar shared in true proportions. A share too thin for a finger keeps 48 px and the others pay for it. */
function Shares({ venues }: { venues: AdminBusiness['venues'] }) {
  const t = useT(copy);
  const f = useFormat();
  const parts: { which: Exclude<VenueSet, 'quiet'>; count: number }[] = [
    { which: 'paying', count: venues.paying },
    { which: 'trial', count: venues.trial },
    { which: 'free', count: venues.free },
  ];
  const some = parts.filter(({ count }) => count > 0);
  if (!some.length) return null;
  return (
    <Block>
      <Pair kind="small"><span className="k-eyebrow">{t('shares')}</span><b>{f.number(venues.public)}</b></Pair>
      <div className="bz-bar" role="group" aria-label={t('shares')}>
        {some.map(({ which, count }) => (
          <button key={which} type="button" data-press="" data-which={which} data-morph={`biz-${which}`} style={{ flexGrow: count }} aria-label={t('shareLabel', { name: t(which), count })}
            onPointerDown={() => feel('ugiecie')} onClick={(event) => router.push('admin.business-venues', { which }, pressOf(event, event.currentTarget, `biz-${which}`))}>
            {f.number(count)}
          </button>
        ))}
      </div>
      <div className="bz-parts" aria-hidden="true">{some.map(({ which, count }) => <span key={which} data-which={which}>{f.number(count)} {t(which)}</span>)}</div>
    </Block>
  );
}

const daysSince = (at: string) => Math.max(1, Math.floor((data.serverNow() - Date.parse(at)) / DAY));

/** Whoever pays and has no guests leaves next: this is the call of the day. */
function Quiet({ rows }: { rows: AdminBusiness['quietVenues'] }) {
  const t = useT(copy);
  const [first] = rows;
  if (!first) return null;
  return (
    <Block>
      <Pair kind="small">
        <span className="k-eyebrow" data-acc="">{first.lastTapAt ? t('silent', { count: daysSince(first.lastTapAt) }) : t('silentAlways')}</span>
        {rows.length > 1 ? <TextButton onPress={() => router.push('admin.business-venues', { which: 'quiet' })}>{t('moreQuiet', { count: rows.length - 1 })}</TextButton> : null}
      </Pair>
      <Word heading={2}>{first.name}</Word>
      <div className="bz-gap"><CallButton phone={first.phone} name={first.name} /></div>
    </Block>
  );
}

function Endings({ business: { renewals, trials } }: { business: AdminBusiness }) {
  const t = useT(copy);
  const f = useFormat();
  const words = useWords();
  const now = data.serverNow();
  const soon = trials.filter(({ until }) => Date.parse(until) < now + 10 * DAY);
  const rows = [
    ...renewals.map(({ venue, plan, until }) => ({ id: venue.id, name: venue.name, sub: t('planEnds', { plan: words.plan[plan].name }), until })),
    ...soon.map(({ id, name, until }) => ({ id, name, sub: t('trialEnds'), until })),
  ].sort((a, b) => (a.until < b.until ? -1 : 1));
  if (!rows.length) return null;
  return (
    <>
      <SectionHead>{t('ends')}</SectionHead>
      <List label={t('ends')}>
        {rows.map(({ id, name, sub, until }) => (
          <Item key={id} morph={`venue-${id}`} sub={sub} end={f.day(until, { now })} onPress={(press) => router.push('admin.venue', { venueId: id }, press)}>{name}</Item>
        ))}
      </List>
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
    <Block>
      <Pair kind="small"><span className="k-eyebrow">{nameOf(month.month, 'long')}</span><Text kind="small" as="span">{`${t('joined', { count: month.joined })}, ${t('left', { count: month.left }).toLowerCase()}`}</Text></Pair>
      <Word>{f.money(month.mrrGrosze)}</Word>
      <Bars label={t('months')} height={150} value={month.month} onSelect={setChosen} format={(grosze) => f.number(grosze / 100, 0)}
        bars={months.map((one) => ({ id: one.month, name: nameOf(one.month, 'short').slice(0, 1), value: one.mrrGrosze, label: t('monthLabel', { month: nameOf(one.month, 'long'), money: f.money(one.mrrGrosze) }) }))} />
    </Block>
  );
}
