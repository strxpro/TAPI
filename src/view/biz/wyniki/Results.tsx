import { useMemo, useRef, useState } from 'react';
import { data, useQuery, venueToday } from '../../api';
import type { BizResults, DateKey, Weekday } from '../../api/contract';
import { DAY_STARTS, PLANS } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary, noun } from '../../i18n/glossary';
import { Block, Choice, Count, Empty, Item, Line, List, Pair, Screen, Text, Wait, Word } from '../../kit';
import { router, useScroll, useVenueId } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { useLetters } from '../dzis/short';
import { Columns, type Column } from './Columns';
import { copy } from './copy';
import { useRoom } from './room';
import { Trouble } from './Trouble';

type Range = 'week' | 'month';
const LENGTH: Record<Range, number> = { week: 7, month: 30 };
const DAY_MS = 86_400_000;
const EVENING_LEFT_MS = Number(DAY_STARTS.slice(0, 2)) * 3_600_000;

const addDays = (date: DateKey, days: number): DateKey => new Date(Date.parse(`${date}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const weekdayOf = (date: DateKey): Weekday => ((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7 + 1) as Weekday;

export default function Results({ entryKey }: ScreenProps<'biz.results'>) {
  const t = useT(copy);
  const room = useRoom();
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
    <Screen
      scroll
      scrollRef={box}
      left={<h1 className="k-text k-sub">{t('title')}</h1>}
      onClose={() => router.back()}
      footer={venue.data && !blank ? <Choice label={t('range')} value={range} onChange={setRange} height={66} options={[{ id: 'week', name: t('week') }, { id: 'month', name: t('month') }]} /> : null}
    >
      {failed ? <Trouble error={failed} onAgain={again} height={room(690)} />
        : venue.data && !allowed ? <Locked />
        : venue.data && results.data ? <Answer key={range} range={range} name={venue.data.name} plan={plan} owner={venue.data.role === 'owner'} results={results.data} old={results.old} />
        : <Loading />}
    </Screen>
  );
}

const isEmpty = ({ taps, coupons, bookings }: BizResults): boolean => !taps && !coupons.used && !coupons.claimed && !bookings.count;

function Loading() {
  const room = useRoom();
  return <Wait blocks={[1.5, 1, 0.5]} height={room(610)} />;
}

function Locked() {
  const t = useT(copy);
  const room = useRoom();
  const words = glossary[useLocale()];
  return (
    <Empty title={t('lockedTitle')} tone="number" height={room(560)} next={{ name: words.buttons.seePlans, onPress: () => router.push('biz.plan') }}>
      {t('locked', { base: PLANS.base.resultsDays, pro: PLANS.pro.resultsDays })}
    </Empty>
  );
}

function Answer({ range, name, plan, owner, results, old }: { range: Range; name: string; plan: keyof typeof PLANS; owner: boolean; results: BizResults; old: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const room = useRoom();
  const letters = useLetters();
  const [day, setDay] = useState<DateKey | null>(null);
  const { taps, guests, before, coupons, bookings, days } = results;
  const last = results.to;

  const columns = useMemo(
    () => days.map(({ date, taps: value }): Column => ({
      id: date,
      value,
      name: range === 'month' ? f.date(date, 'short', { now: Date.parse(date) }) : date === last ? t('today') : f.weekday(weekdayOf(date), 'short').replace('.', ''),
      label: `${f.date(date, 'weekday')}, ${value} ${noun(locale, value, 'tap')}`,
    })),
    [days, range, last, f, t, locale],
  );

  const open = days.find(({ date }) => date === day);
  const nothing = isEmpty(results);
  if (nothing) {
    return before
      ? <Empty title={t('quietTitle')} tone="number" height={room(560)} {...(owner && { next: { name: t('emptyStep'), onPress: () => router.push('biz.stands') } })}>{t('quiet', { days: LENGTH[range] })}</Empty>
      : <Empty title={t('emptyTitle')} tone="number" height={room(560)} {...(owner && { next: { name: t('emptyStep'), onPress: () => router.push('biz.stands') } })}>{owner ? t('emptyOwner') : t('emptyStaff')}</Empty>;
  }

  const change = before ? taps - before.taps : null;
  const compared = change === null ? '' : change > 0 ? t('more', { count: change }) : change < 0 ? t('less', { count: -change }) : t('same');
  const alsoThatDay = open ? [
    ...(open.coupons ? [`${open.coupons} ${noun(locale, open.coupons, 'coupon')}`] : []),
    ...(open.bookings ? [`${open.bookings} ${noun(locale, open.bookings, 'booking')}`] : []),
  ].join(', ') : '';

  return (
    <>
      <Block tone="number" height={Math.round(room(330) * (1 + (letters - 1) * 0.6))} pad="18px 20px 20px">
        <Pair kind="small"><span>{open ? f.date(open.date, 'weekday') : name}</span><span>{open ? '' : compared}</span></Pair>
        <div style={{ flex: 1, display: 'flex', margin: '10px 0' }} aria-live="polite">
          {open
            ? <Word align="middle" valign="middle" lines={1}>{f.number(open.taps, 0)}</Word>
            : <Count value={taps} from={0} format={(n) => f.number(n, 0)} align="middle" valign="middle" />}
        </div>
        <Text>
          {open ? t('inDay', { noun: noun(locale, open.taps, 'tap') }) : t('inDays', { noun: noun(locale, taps, 'tap'), days: LENGTH[range] })}
          <br />
          {open ? alsoThatDay || '\u00A0' : guests.returning ? t('returned', { count: guests.returning }) : t('nobodyBack')}
        </Text>
      </Block>

      <Columns label={t('chart')} columns={columns} value={day} onChange={setDay} height={room(230)} />

      {guests.unique > 0 ? <People fresh={guests.new} back={guests.returning} /> : null}
      {results.hours.length > 0 ? <Hours hours={results.hours} /> : null}

      <Line height={room(170)}>
        <Block tone="card" onPress={() => router.select('biz.offers')} label={`${coupons.used} ${noun(locale, coupons.used, 'coupon')}`} pad="16px 18px">
          <Word valign="middle">{f.number(coupons.used, 0)}</Word>
          <Text style={{ marginTop: 6 }}>{noun(locale, coupons.used, 'coupon')}</Text>
        </Block>
        {PLANS[plan].bookings || bookings.count > 0 ? (
          <Block tone="block" onPress={() => router.select('biz.bookings')} label={`${bookings.count} ${noun(locale, bookings.count, 'booking')}`} pad="16px 18px">
            <Word valign="middle">{f.number(bookings.count, 0)}</Word>
            <Text style={{ marginTop: 6 }}>{noun(locale, bookings.count, 'booking')}</Text>
          </Block>
        ) : null}
      </Line>

      {results.offers.length > 0 ? (
        <List title={t('offers')} aside={t('used')}>
          {results.offers.map(({ id, title, used }) => <Item key={id} end={f.number(used, 0)}>{f.pick(title)}</Item>)}
        </List>
      ) : null}
      {coupons.claimed + bookings.guests + bookings.noShows + results.reviews.count > 0 ? (
        <List label={t('details')}>
          {coupons.claimed > 0 ? <Item end={f.number(coupons.claimed, 0)}>{t('claimed')}</Item> : null}
          {bookings.guests > 0 ? <Item end={f.number(bookings.guests, 0)}>{t('guestsSeated')}</Item> : null}
          {bookings.noShows > 0 ? <Item end={f.number(bookings.noShows, 0)}>{t('noShows')}</Item> : null}
          {results.reviews.count > 0 ? <Item end={f.number(results.reviews.count, 0)} {...(results.reviews.average !== null && { sub: t('average', { stars: f.number(results.reviews.average) }) })} onPress={(press) => router.push('biz.reviews', {}, press)}>{t('reviews')}</Item> : null}
        </List>
      ) : null}
      {plan === 'base' && owner ? (
        <List label={t('limit', { base: PLANS.base.resultsDays })}>
          <Item sub={t('limitMore', { pro: PLANS.pro.resultsDays })} onPress={(press) => router.push('biz.plan', {}, press)}>{t('limit', { base: PLANS.base.resultsDays })}</Item>
        </List>
      ) : null}
      {old ? <Text kind="note" align="middle" style={{ padding: 12 }}>{t('old')}</Text> : null}
    </>
  );
}

/** Two blocks that share one width: the more of these guests, the more of it. */
function People({ fresh, back }: { fresh: number; back: number }) {
  const t = useT(copy);
  const f = useFormat();
  const room = useRoom();
  const all = fresh + back;
  // Below a quarter the word would not fit; the number still says the truth.
  const share = (part: number) => Math.max(0.28, part / all);
  return (
    <Line height={room(128)} role="group" aria-label={t('people', { fresh, back })}>
      {fresh > 0 ? (
        <Block tone="open" grow={share(fresh)} pad="14px 16px 14px">
          <Word valign="middle">{f.number(fresh, 0)}</Word>
          <Text kind="small" style={{ marginTop: 6 }}>{t('fresh')}</Text>
        </Block>
      ) : null}
      {back > 0 ? (
        <Block tone="yes" grow={share(back)} pad="14px 16px 14px">
          <Word valign="middle">{f.number(back, 0)}</Word>
          <Text kind="small" style={{ marginTop: 6 }}>{t('back')}</Text>
        </Block>
      ) : null}
    </Line>
  );
}

/** Midnight comes after eleven in the evening here, as it does behind a bar. */
const inNight = (hour: number) => (hour - Number(DAY_STARTS.slice(0, 2)) + 24) % 24;

function Hours({ hours }: { hours: BizResults['hours'] }) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const room = useRoom();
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
      return { id: time, value, label: `${time}, ${value} ${noun(locale, value, 'tap')}` };
    });
    return { columns: list, best: list.reduce((most, one) => (one.value > most.value ? one : most)) };
  }, [hours, f, locale]);
  const now = columns.find(({ id }) => id === picked) ?? best;
  const taps = `${f.number(now.value, 0)} ${noun(locale, now.value, 'tap')}`;
  return (
    <Block tone="card" height={room(320)} pad="18px 18px 16px">
      <Word valign="middle" lines={1} heading={2}>{now.id}</Word>
      <Text style={{ margin: '6px 0 16px' }}>{now === best ? t('peak') : t('atHour', { taps })}</Text>
      <Columns label={t('hours')} columns={columns} value={now.id} onChange={(id) => setPicked(id)} height={room(110)} tone="tint" activeTone="flip" />
    </Block>
  );
}
