/** „Rezerwacje”: how many people come that day and when, the one that waits for an answer, and under it everybody in the order they come. */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { BizBooking, Id } from '../../api/contract';
import { data, useQuery } from '../../api';
import { BOOKING, DAY_STARTS } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Button, Days, Empty, feel, Icon, IconButton, Wait } from '../../kit';
import { calm } from '../../motion';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { Big, Dots, HUE, Key, Part, Sun, Way, type DotCol } from '../dzis/Sun';
import { Trouble, useHere, useLostAccess } from '../dzis/venue';
import { AskCard } from './AskCard';
import { useAnswers } from './answer';
import { copy } from './copy';
import { addDays, minutes, workday } from './day';
import './rezerwacje.css';

const SITS = new Set<BizBooking['status']>(['pending', 'confirmed', 'arrived']);

export default function Bookings({ params, entryKey }: ScreenProps<'biz.bookings'>) {
  const t = useT(copy);
  const here = useHere();
  if (here.status === 'loading' || !here.id) return <Sun name={t('title')} top={here.status === 'error' ? <Trouble error={here.error} onAgain={here.again} /> : <Wait blocks={[0.8, 1.6, 2]} />} />;
  return <Book key={here.id} venueId={here.id} base={here.venue?.plan === 'base'} owner={here.owner} params={params} entryKey={entryKey} />;
}

function Book({ venueId, base, owner, params, entryKey }: { venueId: Id; base: boolean; owner: boolean; params: ScreenProps<'biz.bookings'>['params']; entryKey: string }) {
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
    return <Sun name={t('title')} help="biz.bookings" top={<Empty title={t('proTitle')} {...(owner && { next: { name: t('plans'), onPress: () => router.push('biz.plan') } })}>{t('proText')}</Empty>} />;
  }
  const settings = (press: Parameters<typeof router.push>[2]) => router.push('biz.booking-settings', {}, press);
  const top = (
    <>
      <Days label={t('day')} days={days} value={date} today={today} onChange={pick} />
      {!fresh ? (day.status === 'error' ? <Trouble error={day.error} onAgain={day.refetch} /> : <Wait blocks={[1.6, 0.8, 1.6]} />) : (
        <div className="rz-top" key={date}>
          {all.length || late.length ? (
            <>
              <Big value={guests} unit={`${t('guests', { count: guests })}, ${spoken}`} share={guests > 99 ? 0.8 : 0.6} {...(peak && { note: t('fullest', { time: peak.hour, taken: peak.taken, seats: fresh.seats }) })} />
              <Hours bookings={all} />
            </>
          ) : (
            <div className="rz-empty"><h2>{t(fresh.open ? 'freeDay' : 'closedDay')}</h2><p>{fresh.open ? (base ? '' : t('freeDayText')) : t('closedDayText')}</p></div>
          )}
          <div className="su-card rz-asks">
            {ask ? <AskCard venueId={venueId} booking={ask} behind={asks.length - 1} /> : null}
            {elsewhere ? <Way card icon="bell" hue={HUE.points} onPress={() => pick(elsewhere.date)}>{t('waitElsewhere', { count: elsewhere.pending, day: f.day(elsewhere.date, now) })}</Way> : null}
            {base ? <Way card icon="crown" hue={HUE.stories} sub={t('noPlanText')} onPress={(press) => (owner ? router.push('biz.plan', {}, press) : settings(press))}>{t('noPlan')}</Way>
              : rules.data && !rules.data.enabled ? <Way card icon="lock" hue={HUE.events} {...(owner && { sub: t('offText') })} onPress={settings}>{t('off')}</Way> : null}
          </div>
          {base ? null : <Button icon="plus" onPress={add}>{t('add')}</Button>}
        </div>
      )}
    </>
  );
  return (
    <Sun name={t('title')} scrollRef={box} help="biz.bookings" tools={<Key icon="gear" word={t('rulesWord')} label={t('rules')} onPress={settings} />} top={top}>
      {rest.length || late.length ? (
        <>
          {rest.length ? <Guests venueId={venueId} title={spoken.charAt(0).toUpperCase() + spoken.slice(1)} bookings={rest} /> : null}
          {late.length ? <Guests venueId={venueId} title={t('night')} bookings={late} /> : null}
        </>
      ) : null}
    </Sun>
  );
}

/** Who sits down when: one dot is one person. */
function Hours({ bookings }: { bookings: readonly BizBooking[] }) {
  const t = useT(copy);
  const [picked, setPicked] = useState<string | null>(null);
  const cols = useMemo(() => {
    const sums = new Map<number, number>();
    for (const { time, party, status } of bookings) if (SITS.has(status)) sums.set(Number(time.slice(0, 2)), (sums.get(Number(time.slice(0, 2))) ?? 0) + party);
    if (!sums.size) return [];
    // Never fewer columns than a hand can tell apart.
    const last = Math.max(...sums.keys());
    const first = Math.max(0, Math.min(...sums.keys(), last - 6));
    return Array.from({ length: last - first + 1 }, (_, i): DotCol => {
      const hour = first + i;
      const value = sums.get(hour) ?? 0;
      return { id: String(hour), name: String(hour), value, label: `${hour}:00, ${t('people', { count: value })}` };
    });
  }, [bookings, t]);
  if (!cols.length) return null;
  return <Dots label={t('hoursOf')} cols={cols} value={picked} onSelect={setPicked} rows={4} idle={t('hoursOf')} of={(count) => t('people', { count })} />;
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

/** Who comes, in the order they come. A guest at the door is marked with one touch, without opening anything. */
function Guests({ venueId, title, bookings }: { venueId: Id; title: string; bookings: readonly BizBooking[] }) {
  const t = useT(copy);
  const answers = useAnswers(venueId);
  return (
    <Part title={title} aside={t('people', { count: bookings.filter(({ status }) => SITS.has(status)).reduce((sum, { party }) => sum + party, 0) })}>
      <ul className="rz-guests">
        {bookings.map((booking, i) => {
          const { id, name, party, time, status, note, staffNote, date, next } = booking;
          const over = !SITS.has(status);
          const words = note ?? staffNote;
          return (
            <li key={id} className="k-rise" data-over={over || undefined} data-here={status === 'arrived' || undefined} style={{ '--turn': Math.min(i, 8) } as object} {...barwa(HUE.bookings)}>
              <button type="button" className="rz-guest" data-press="" aria-label={t('show', { time, name, people: t('people', { count: party }) })} onPointerDown={() => feel('dotyk')} onClick={() => sheets.open('biz-booking', { bookingId: id, date })}>
                <b className="rz-time">{time}</b>
                <span><b>{name}</b><small>{over ? (status === 'no_show' ? t('missed') : t('cancelled')) : t('people', { count: party })}</small>{words && !over ? <small className="rz-words">{words}</small> : null}</span>
              </button>
              {status === 'arrived' ? <span className="rz-here"><Icon name="check" size={18} weight={2.8} />{t('here')}</span>
                : next.includes('arrived') ? <IconButton icon="check" look="soft" label={`${t('came')}: ${name}`} busy={answers.busy} onPress={() => void answers.mark(booking, 'arrived').then((ok) => ok && feel('zgoda'))} />
                : null}
            </li>
          );
        })}
      </ul>
    </Part>
  );
}
