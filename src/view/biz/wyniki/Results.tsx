import { useMemo, useRef, useState, type CSSProperties } from 'react';
import { data, useQuery, venueToday } from '../../api';
import type { BizResults, DateKey } from '../../api/contract';
import { DAY_STARTS, PLANS } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Count, Empty, Item, Line, List, PageHead, Screen, Segments, Stat, Text, Wait } from '../../kit';
import { router, useScroll, useVenueId } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Columns, type Column } from './Columns';
import { weekdayOf } from '../rezerwacje/day';
import { copy } from './copy';
import { Trouble } from './Trouble';
import './wyniki.css';

type Range = 'week' | 'month';
const LENGTH: Record<Range, number> = { week: 7, month: 30 };
const DAY_MS = 86_400_000;
const EVENING_LEFT_MS = Number(DAY_STARTS.slice(0, 2)) * 3_600_000;

const addDays = (date: DateKey, days: number): DateKey => new Date(Date.parse(`${date}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

export default function Results({ entryKey }: ScreenProps<'biz.results'>) {
  const t = useT(copy);
  const venueId = useVenueId();
  const [range, setRange] = useState<Range>('week');
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);

  const venue = useQuery('biz.venue.get', { venueId: venueId ?? '' }, { enabled: venueId !== null });
  const plan = venue.data?.plan ?? 'base';
  const allowed = LENGTH[range] <= PLANS[plan].resultsDays;
  // At one in the morning it is still last night, the same as in „Dziś”.
  const to = venueToday(data.serverNow() - EVENING_LEFT_MS, venue.data?.timezone);
  const from = addDays(to, 1 - LENGTH[range]);
  const results = useQuery('biz.results.get', { venueId: venueId ?? '', from, to }, { enabled: Boolean(venue.data) && allowed });

  const again = () => {
    if (venue.status === 'error') void venue.refetch();
    if (results.status === 'error') void results.refetch();
  };
  const failed = venue.status === 'error' ? venue.error : allowed && results.status === 'error' ? results.error : null;

  // Nobody has tapped here yet, and the plan has no longer range: nothing to switch to.
  const blank = range === 'week' && LENGTH.month > PLANS[plan].resultsDays && results.data !== undefined && !results.data.before && isEmpty(results.data);

  return (
    <Screen scroll scrollRef={box} onClose={() => router.back()}>
      <PageHead bar={false} title={t('title')} eyebrow={venue.data?.name} />
      {venue.data && !blank ? <Segments label={t('range')} value={range} onChange={setRange} options={[{ id: 'week', name: t('week') }, { id: 'month', name: t('month') }]} /> : null}
      {failed ? <Trouble error={failed} onAgain={again} />
        : venue.data && !allowed ? <Locked />
        : venue.data && results.data ? <Answer key={range} range={range} plan={plan} owner={venue.data.role === 'owner'} results={results.data} old={results.old} />
        : <Wait blocks={[2.6, 1, 1]} height={520} />}
    </Screen>
  );
}

const isEmpty = ({ taps, coupons, bookings }: BizResults): boolean => !taps && !coupons.used && !coupons.claimed && !bookings.count;

function Locked() {
  const t = useT(copy);
  const words = glossary[useLocale()];
  return (
    <Empty title={t('lockedTitle')} next={{ name: words.buttons.seePlans, onPress: () => router.push('biz.plan') }}>
      {t('locked', { base: PLANS.base.resultsDays, pro: PLANS.pro.resultsDays })}
    </Empty>
  );
}

function Answer({ range, plan, owner, results, old }: { range: Range; plan: keyof typeof PLANS; owner: boolean; results: BizResults; old: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const [day, setDay] = useState<DateKey | null>(null);
  const { taps, guests, before, coupons, bookings, days } = results;
  const last = results.to;

  const columns = useMemo(
    () => days.map(({ date, taps: value }): Column => ({
      id: date,
      value,
      name: range === 'month' ? f.date(date, 'short', { now: Date.parse(date) }) : date === last ? t('today') : f.weekday(weekdayOf(date), 'short').replace('.', ''),
      label: `${f.date(date, 'weekday')}, ${t('scans', { count: value })}`,
    })),
    [days, range, last, f, t],
  );

  const open = days.find(({ date }) => date === day);
  const nothing = isEmpty(results);
  if (nothing) {
    return before
      ? <Empty title={t('quietTitle')} {...(owner && { next: { name: t('emptyStep'), onPress: () => router.push('biz.stands') } })}>{t('quiet', { days: LENGTH[range] })}</Empty>
      : <Empty title={t('emptyTitle')} {...(owner && { next: { name: t('emptyStep'), onPress: () => router.push('biz.stands') } })}>{owner ? t('emptyOwner') : t('emptyStaff')}</Empty>;
  }

  const change = before ? taps - before.taps : null;
  const compared = change === null ? '' : change > 0 ? t('more', { count: change }) : change < 0 ? t('less', { count: -change }) : t('same');
  const good = change !== null && change > 0;

  return (
    <>
      <section className="wy-card k-rise">
        <p className="wy-over"><span>{open ? f.date(open.date, 'weekday') : t(range)}</span>{!open && compared ? <span className={good ? 'k-acc' : undefined}>{compared}</span> : null}</p>
        <div className="wy-big" aria-live="polite">
          {open ? <b key={open.date} className="k-quick">{f.number(open.taps, 0)}</b> : <Count value={taps} from={0} format={(n) => f.number(n, 0)} />}
          <span>{open ? t('inDay', { count: open.taps }) : t('inDays', { count: taps, days: LENGTH[range] })}</span>
        </div>
        <Columns label={t('chart')} columns={columns} value={day} onChange={setDay} height={150} />
      </section>

      <Line className="k-rise" style={{ '--turn': 1 } as CSSProperties}>
        <Stat name={t('fresh')} value={guests.new} />
        <Stat name={t('back')} value={guests.returning} />
      </Line>
      <Line className="k-rise" style={{ '--turn': 2 } as CSSProperties}>
        <Stat name={t('coupons')} value={coupons.used} onPress={() => router.select('biz.offers')} label={`${t('coupons')}: ${coupons.used}`} />
        {PLANS[plan].bookings || bookings.count > 0 ? <Stat name={t('bookings')} value={bookings.count} onPress={() => router.select('biz.bookings')} label={`${t('bookings')}: ${bookings.count}`} /> : null}
      </Line>

      {results.hours.length > 0 ? <Hours hours={results.hours} /> : null}

      {results.offers.length > 0 ? (
        <List title={t('offers')} aside={t('used')}>
          {results.offers.map(({ id, title, used }) => <Item key={id} end={<b>{f.number(used, 0)}</b>}>{f.pick(title)}</Item>)}
        </List>
      ) : null}
      {coupons.claimed + bookings.guests + bookings.noShows + results.reviews.count > 0 ? (
        <List title={t('details')}>
          {coupons.claimed > 0 ? <Item end={<b>{f.number(coupons.claimed, 0)}</b>}>{t('claimed')}</Item> : null}
          {bookings.guests > 0 ? <Item end={<b>{f.number(bookings.guests, 0)}</b>}>{t('guestsSeated')}</Item> : null}
          {bookings.noShows > 0 ? <Item end={<b>{f.number(bookings.noShows, 0)}</b>}>{t('noShows')}</Item> : null}
          {results.reviews.count > 0 ? <Item arrow end={<b>{f.number(results.reviews.count, 0)}</b>} {...(results.reviews.average !== null && { sub: t('average', { stars: f.number(results.reviews.average) }) })} onPress={(press) => router.push('biz.reviews', {}, press)}>{t('reviews')}</Item> : null}
        </List>
      ) : null}
      {plan === 'base' && owner ? (
        <List label={t('limit', { base: PLANS.base.resultsDays })}>
          <Item icon="crown" sub={t('limitMore', { pro: PLANS.pro.resultsDays })} onPress={(press) => router.push('biz.plan', {}, press)}>{t('limit', { base: PLANS.base.resultsDays })}</Item>
        </List>
      ) : null}
      {old ? <Text kind="note" align="middle" style={{ padding: 12 }}>{t('old')}</Text> : null}
    </>
  );
}

/** Midnight comes after eleven in the evening here, as it does behind a bar. */
const inNight = (hour: number) => (hour - Number(DAY_STARTS.slice(0, 2)) + 24) % 24;

function Hours({ hours }: { hours: BizResults['hours'] }) {
  const t = useT(copy);
  const f = useFormat();
  const [picked, setPicked] = useState<string | null>(null);
  const { columns, best } = useMemo(() => {
    const sums = new Map<number, number>();
    for (const { hour, taps } of hours) sums.set(hour, (sums.get(hour) ?? 0) + taps);
    const places = [...sums.keys()].map(inNight);
    const first = Math.min(...places);
    const list = Array.from({ length: Math.max(...places) - first + 1 }, (_, i): Column => {
      const hour = (first + i + Number(DAY_STARTS.slice(0, 2))) % 24;
      const value = sums.get(hour) ?? 0;
      const time = f.time(`${String(hour).padStart(2, '0')}:00`);
      return { id: time, value, name: String(hour), label: `${time}, ${t('scans', { count: value })}` };
    });
    return { columns: list, best: list.reduce((most, one) => (one.value > most.value ? one : most)) };
  }, [hours, f, t]);
  const now = columns.find(({ id }) => id === picked) ?? best;
  return (
    <section className="wy-card k-rise" style={{ '--turn': 3 } as CSSProperties}>
      <h2 className="wy-head">{t('peakHead', { time: best.id })}</h2>
      <p className="wy-sub">{picked && now !== best ? `${now.id}, ${t('scans', { count: now.value })}` : t('peak')}</p>
      <Columns label={t('hours')} columns={columns} value={now.id} onChange={setPicked} height={112} />
    </section>
  );
}
