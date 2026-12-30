import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { BizBooking, DateKey, Id } from '../../api/contract';
import { data, useQuery, venueToday } from '../../api';
import { BOOKING, DAY_STARTS } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Block, Count, Days, Empty, Line, Pair, Screen, Stack, Text, TextButton, Wait, Word, type Tone } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Trouble, useHere, useLostAccess } from '../dzis/venue';
import { AskCard } from './AskCard';
import { useLetters, useNarrow } from '../dzis/short';
import { useRoom } from '../wyniki/room';
import { copy } from './copy';
import './rezerwacje.css';

const DAY = 86_400_000;
export const addDays = (date: DateKey, by: number): DateKey => new Date(Date.parse(`${date}T12:00:00Z`) + by * DAY).toISOString().slice(0, 10);
/** A day at work: at one in the morning the venue still lives yesterday. */
export const workday = (): DateKey => venueToday(data.serverNow() - Number(DAY_STARTS.slice(0, 2)) * 3_600_000);

const SITS = new Set<BizBooking['status']>(['pending', 'confirmed', 'arrived']);
const SHAPE = [0.5, 1.2, [1, 1], [1.4, 1]] as const;

export default function Bookings({ params, entryKey }: ScreenProps<'biz.bookings'>) {
  const here = useHere();
  if (here.status === 'loading' || !here.id) return <Screen>{here.status === 'error' ? <Trouble error={here.error} onAgain={here.again} /> : <Wait blocks={SHAPE} />}</Screen>;
  return <Book key={here.id} venueId={here.id} base={here.venue?.plan === 'base'} owner={here.owner} params={params} entryKey={entryKey} />;
}

function Book({ venueId, base, owner, params, entryKey }: { venueId: Id; base: boolean; owner: boolean; params: ScreenProps<'biz.bookings'>['params']; entryKey: string }) {
  const t = useT(copy);
  const f = useFormat();
  const room = useRoom();
  const narrow = useNarrow();
  const letters = useLetters();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const today = workday();
  const date = params.date ?? today;
  const first = addDays(today, -1);
  const pick = (next: DateKey) => router.setParams<'biz.bookings'>(entryKey, { date: next });

  const strip = useQuery('biz.bookings.days', { venueId, from: first, to: addDays(today, BOOKING.daysAhead) });
  const day = useQuery('biz.bookings.list', { venueId, date }, { keepPrevious: true });
  const night = useQuery('biz.bookings.list', { venueId, date: addDays(date, 1) }, { keepPrevious: true });
  const rules = useQuery('biz.bookings.settings', { venueId });
  useLostAccess(day.error);

  // Opened from a notification about one booking.
  const wanted = params.bookingId;
  useEffect(() => {
    if (!wanted) return;
    sheets.open('biz-booking', { bookingId: wanted, date });
    router.setParams<'biz.bookings'>(entryKey, { date });
  }, [wanted, date, entryKey]);

  const days = useMemo(
    () => (strip.data ?? Array.from({ length: BOOKING.daysAhead + 2 }, (_, i) => ({ date: addDays(first, i), pending: 0, guests: 0, confirmed: 0 })))
      .map((one) => ({ date: one.date, ...(one.pending ? { note: t('waits', { count: one.pending }) } : one.guests ? { note: `${one.guests} ${t('guests', { count: one.guests })}` } : {}) })),
    [strip.data, first, t],
  );
  const elsewhere = strip.data?.find((one) => one.pending > 0 && one.date !== date && one.date >= today);

  const fresh = day.data?.date === date ? day.data : undefined;
  const all = fresh?.bookings ?? [];
  const asks = all.filter(({ status }) => status === 'pending');
  const rest = all.filter(({ status }) => status !== 'pending');
  const guests = all.filter(({ status }) => status === 'confirmed' || status === 'arrived').reduce((sum, { party }) => sum + party, 0);
  const late = (night.data?.date === addDays(date, 1) ? night.data.bookings : []).filter(({ time, status }) => time < DAY_STARTS && SITS.has(status));
  const ask = asks[0];

  // Without a plan nothing new can be written down, so nobody is asked to fill in a form that ends in a refusal.
  if (base && strip.data && !strip.data.some((one) => one.pending || one.guests || one.confirmed) && fresh && !all.length) {
    return (
      <Screen left={t('title')}>
        <Empty title={t('proTitle')} tone="number" {...(owner && { next: { name: t('plans'), onPress: () => router.push('biz.plan') } })}>{t('proText')}</Empty>
      </Screen>
    );
  }

  return (
    <Screen
      className="b-floor"
      scroll
      scrollRef={box}
      left={f.date(date, narrow ? 'long' : 'weekday', { now: data.serverNow() })}
      {...(!base && { right: <TextButton onPress={() => sheets.open('biz-booking-new', { date })}>{t('add')}</TextButton> })}
    >
      <Days label={t('day')} days={days} value={date} today={today} onChange={pick} />
      {elsewhere ? (
        <Block tone="open" height={76} pad="12px 20px" onPress={() => pick(elsewhere.date)}>
          <Word valign="middle" lines={1}>{t('waitElsewhere', { count: elsewhere.pending, day: f.day(elsewhere.date, { now: data.serverNow() }) })}</Word>
        </Block>
      ) : null}
      {base ? (
        <Block tone="card" height={132} {...(owner && { onPress: (press) => router.push('biz.plan', {}, press) })}><Word>{t('noPlan')}</Word><Text kind="small">{t('noPlanText')}</Text></Block>
      ) : rules.data && !rules.data.enabled ? (
        <Block tone="card" height={132} onPress={(press) => router.push('biz.booking-settings', {}, press)}><Word>{t('off')}</Word>{owner ? <Text kind="small">{t('offText')}</Text> : null}</Block>
      ) : null}
      {!fresh ? (
        day.status === 'error' ? <Trouble error={day.error} onAgain={day.refetch} height={room(440)} /> : <Wait blocks={[1.6, [1, 1], [1.5, 1]]} height={420} />
      ) : (
        <>
          {ask ? <AskCard venueId={venueId} booking={ask} behind={asks.length - 1} height={Math.round(264 * (1 + (letters - 1) * 0.3)) + Math.min(3, asks.length - 1) * 21} /> : null}
          {guests ? (
            <Block tone="number" height={ask ? 132 : 210} pad="14px 18px 12px">
              <Line height={ask ? 104 : 182}>
                <Count value={guests} valign="middle" />
                <Text align="end" style={{ alignSelf: 'end' }}>{t('guests', { count: guests })}</Text>
              </Line>
            </Block>
          ) : null}
          <Hours bookings={rest} asking={asks} seats={fresh.seats} />
          {late.length ? <><Text kind="small" style={{ padding: '10px 14px 2px' }}>{t('night')}</Text><Hours bookings={late} asking={[]} seats={fresh.seats} /></> : null}
          {!all.length && !late.length ? (
            <Empty title={t(fresh.open ? 'freeDay' : 'closedDay')} height={340} {...(fresh.open && !base && { next: { name: t('add'), onPress: () => sheets.open('biz-booking-new', { date }) } })}>
              {fresh.open ? (base ? null : t('freeDayText')) : t('closedDayText')}
            </Empty>
          ) : null}
        </>
      )}
      <Block height={84} morph="biz-rules" onPress={(press) => router.push('biz.booking-settings', {}, press)}><Word valign="middle">{t('rules')}</Word></Block>
    </Screen>
  );
}

/** Two to a line, a big party alone. */
function lines(bookings: readonly BizBooking[]): BizBooking[][] {
  const out: BizBooking[][] = [];
  for (const booking of bookings) {
    const last = out.at(-1);
    if (last?.length === 1 && (last[0]?.party ?? 0) + booking.party <= 7) last.push(booking);
    else out.push([booking]);
  }
  return out;
}

const minutes = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** The day hour by hour: how full it is, and who sits. The bigger the party, the bigger the block. */
function Hours({ bookings, asking, seats }: { bookings: readonly BizBooking[]; asking: readonly BizBooking[]; seats: number }) {
  const t = useT(copy);
  const groups = new Map<string, BizBooking[]>();
  for (const booking of bookings) {
    const hour = `${booking.time.slice(0, 2)}:00`;
    groups.set(hour, [...(groups.get(hour) ?? []), booking]);
  }
  const everyone = [...bookings, ...asking].filter(({ status }) => SITS.has(status));
  /** Sitting at any moment of this hour. */
  const takenAt = (hour: string): number => {
    const from = minutes(hour);
    return everyone.filter((one) => {
      const start = minutes(one.time);
      return start < from + 60 && start + (Date.parse(one.endsAt) - Date.parse(one.startsAt)) / 60_000 > from;
    }).reduce((sum, { party }) => sum + party, 0);
  };
  return (
    <>
      {[...groups].map(([hour, list]) => {
        const taken = takenAt(hour);
        const rows = lines(list);
        const heights = rows.map((row) => 78 + Math.min(12, Math.max(...row.map(({ party }) => party))) * 9);
        const face = <><Word align="middle" valign="middle" lines={1}>{String(Number(hour.slice(0, 2)))}</Word><Text kind="note" align="middle">{t('seats', { taken, seats })}</Text></>;
        return (
          <Line key={hour} height={heights.reduce((sum, height) => sum + height, 0) + (rows.length - 1) * 6}>
            <div className="rz-hour" role="img" aria-label={t('seatsLabel', { time: hour, taken, seats })} style={{ '--share': `${Math.min(100, seats ? (taken / seats) * 100 : 100)}%` } as CSSProperties}>
              <div data-tone="block" aria-hidden="true">{face}</div>
              <div data-tone={taken > seats ? 'open' : 'number'} aria-hidden="true">{face}</div>
            </div>
            <Stack grow={3.3}>
              {rows.map((row, i) => <Line key={row[0]?.id} grow={heights[i] ?? 1}>{row.map((booking) => <Guest key={booking.id} booking={booking} />)}</Line>)}
            </Stack>
          </Line>
        );
      })}
    </>
  );
}

const TONES: Partial<Record<BizBooking['status'], Tone>> = { confirmed: 'card', arrived: 'yes' };

function Guest({ booking }: { booking: BizBooking }) {
  const t = useT(copy);
  const { name, party, time, status } = booking;
  const over = !SITS.has(status);
  // "Pan Teofil" is not "Pan".
  const [first = name] = name.split(' ');
  const short = first.length < 5 ? name : first;
  return (
    <Block
      tone={TONES[status] ?? 'block'}
      grow={over ? 1 : 1 + party * 0.45}
      radius={30}
      pad="12px 16px 14px"
      label={t('show', { time, name, people: t('people', { count: party }) })}
      onPress={() => sheets.open('biz-booking', { bookingId: booking.id, date: booking.date })}
    >
      <div className={over ? 'rz-dim' : ''} style={{ display: 'contents' }}>
        <Pair kind="small"><span>{time.endsWith(':00') ? '' : time}</span><span>{status === 'no_show' ? t('missed') : status === 'cancelled' ? t('cancelled') : party}</span></Pair>
        <Word style={over ? { opacity: 0.6 } : {}}>{short}</Word>
      </div>
    </Block>
  );
}
