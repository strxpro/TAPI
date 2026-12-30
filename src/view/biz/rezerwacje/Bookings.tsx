import { useEffect, useMemo, useRef } from 'react';
import type { BizBooking, Id } from '../../api/contract';
import { data, useQuery } from '../../api';
import { BOOKING, DAY_STARTS } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Chip, Count, Days, Empty, Icon, Item, List, PageHead, Screen, SectionHead, Wait } from '../../kit';
import { calm } from '../../motion';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Trouble, useHere, useLostAccess } from '../dzis/venue';
import { AskCard } from './AskCard';
import { copy } from './copy';
import { addDays, minutes, workday } from './day';
import { Row } from './Row';
import './rezerwacje.css';

const SITS = new Set<BizBooking['status']>(['pending', 'confirmed', 'arrived']);

export default function Bookings({ params, entryKey }: ScreenProps<'biz.bookings'>) {
  const t = useT(copy);
  const here = useHere();
  if (here.status === 'loading' || !here.id) return <Screen><PageHead title={t('title')} />{here.status === 'error' ? <Trouble error={here.error} onAgain={here.again} /> : <Wait blocks={[0.8, 1.6, 2]} />}</Screen>;
  return <Book key={here.id} venueId={here.id} name={here.venue?.name ?? ''} base={here.venue?.plan === 'base'} owner={here.owner} params={params} entryKey={entryKey} />;
}

function Book({ venueId, name, base, owner, params, entryKey }: { venueId: Id; name: string; base: boolean; owner: boolean; params: ScreenProps<'biz.bookings'>['params']; entryKey: string }) {
  const t = useT(copy);
  const f = useFormat();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const today = workday();
  const date = params.date ?? today;
  const first = addDays(today, -1);
  const pick = (next: string) => router.setParams<'biz.bookings'>(entryKey, { date: next });
  useEffect(() => router.onReselect((tab) => {
    if (tab === 'biz.bookings') box.current?.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
  }), []);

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
  const add = () => sheets.open('biz-booking-new', { date });
  const peak = fresh && fresh.seats ? fullest(all) : null;
  const now = { now: data.serverNow() };
  const spoken = f.day(date, now);

  // Without a plan nothing new can be written down, so nobody is asked to fill in a form that ends in a refusal.
  if (base && strip.data && !strip.data.some((one) => one.pending || one.guests || one.confirmed) && fresh && !all.length) {
    return (
      <Screen>
        <PageHead eyebrow={name} title={t('title')} />
        <Empty title={t('proTitle')} {...(owner && { next: { name: t('plans'), onPress: () => router.push('biz.plan') } })}>{t('proText')}</Empty>
      </Screen>
    );
  }

  return (
    <Screen scroll scrollRef={box}>
      <PageHead eyebrow={f.date(date, 'weekday', now)} title={t('title')} />
      <Days label={t('day')} days={days} value={date} today={today} onChange={pick} />
      {elsewhere ? <Row icon="bell" title={t('waitElsewhere', { count: elsewhere.pending, day: f.day(elsewhere.date, now) })} onPress={() => pick(elsewhere.date)} /> : null}
      {base ? <Row icon="crown" title={t('noPlan')} text={t('noPlanText')} {...(owner && { onPress: (press) => router.push('biz.plan', {}, press) })} />
        : rules.data && !rules.data.enabled ? <Row icon="lock" title={t('off')} {...(owner && { text: t('offText') })} onPress={(press) => router.push('biz.booking-settings', {}, press)} /> : null}
      {!fresh ? (
        day.status === 'error' ? <Trouble error={day.error} onAgain={day.refetch} /> : <Wait blocks={[0.6, 1.8, 0.8, 0.8]} />
      ) : (
        <div className="rz-day" key={date}>
          {ask ? <AskCard venueId={venueId} booking={ask} behind={asks.length - 1} /> : null}
          <header className="rz-dayhead">
            <h2>{spoken.charAt(0).toUpperCase() + spoken.slice(1)}</h2>
            {base ? null : <Chip icon="plus" onPress={add}>{t('add')}</Chip>}
            {guests ? <p><Count value={guests} />{` ${t('guests', { count: guests })}`}{peak ? <>{' · '}{t('fullest', { time: peak.hour, taken: peak.taken, seats: fresh.seats })}</> : null}</p> : null}
          </header>
          {rest.length ? <Guests bookings={rest} /> : null}
          {late.length ? <><SectionHead>{t('night')}</SectionHead><Guests bookings={late} /></> : null}
          {!all.length && !late.length ? (
            <Empty title={t(fresh.open ? 'freeDay' : 'closedDay')}>
              {fresh.open ? (base ? null : t('freeDayText')) : t('closedDayText')}
            </Empty>
          ) : null}
        </div>
      )}
      <Row
        icon="gear"
        title={t('rules')}
        morph="biz-rules"
        text={rules.data ? [`${rules.data.seats} ${t('seatsWord', { count: rules.data.seats })}`, rules.data.autoConfirmUpTo ? `${t('auto')} ${t('people', { count: rules.data.autoConfirmUpTo })}` : t('autoNone')].join(' · ') : undefined}
        onPress={(press) => router.push('biz.booking-settings', {}, press)}
      />
    </Screen>
  );
}

/** The hour with most people at the tables. */
function fullest(bookings: readonly BizBooking[]): { hour: string; taken: number } | null {
  const sitting = bookings.filter(({ status }) => SITS.has(status));
  let best: { hour: string; taken: number } | null = null;
  for (const { time } of sitting) {
    const at = minutes(time);
    const taken = sitting.filter((one) => {
      const start = minutes(one.time);
      return start <= at && start + (Date.parse(one.endsAt) - Date.parse(one.startsAt)) / 60_000 > at;
    }).reduce((sum, { party }) => sum + party, 0);
    if (!best || taken > best.taken) best = { hour: time, taken };
  }
  return best;
}

/** Who comes, in the order they come. */
function Guests({ bookings }: { bookings: readonly BizBooking[] }) {
  const t = useT(copy);
  return (
    <div className="k-rise">
      <List>
        {bookings.map((booking) => {
          const { id, name, party, time, status, note, staffNote, date } = booking;
          const over = !SITS.has(status);
          return (
            <Item
              key={id}
              start={<b className="rz-time" data-over={over || undefined}>{time}</b>}
              sub={[t('people', { count: party }), note ?? staffNote].filter(Boolean).join(' · ')}
              end={status === 'arrived' ? <span className="k-tag"><Icon name="check" size={11} weight={2.6} />{t('here')}</span> : over ? <span className="rz-over">{status === 'no_show' ? t('missed') : t('cancelled')}</span> : undefined}
              arrow
              label={t('show', { time, name, people: t('people', { count: party }) })}
              onPress={() => sheets.open('biz-booking', { bookingId: id, date })}
            >
              <span className={over ? 'rz-dim' : ''}>{name}</span>
            </Item>
          );
        })}
      </List>
    </div>
  );
}
