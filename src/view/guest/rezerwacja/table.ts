/** Choosing a table: how many, which day, what time. The rules of the sheet, and of the big button on the page of a venue. */
import { useEffect, useRef, useState } from 'react';
import { data, isApiError, requireSession, useMutation, useProblem, useQuery, venueToday } from '../../api';
import type { DateKey, Id, Slot, VenueDetail } from '../../api/contract';
import { useT } from '../../i18n/core';
import { feel, say } from '../../kit';
import { router } from '../../shell/app';
import { copy } from './copy';
import { rememberBooking } from './known';

export type BookedVenue = Pick<VenueDetail, 'id' | 'name' | 'timezone' | 'phone'> & { booking: NonNullable<VenueDetail['booking']> };

export const addDays = (date: DateKey, days: number): DateKey => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
/** How far the nearest free day is looked for by itself. */
const LOOK_DAYS = 14;
const DEFAULT_PARTY = 2;

export interface Table {
  venue: BookedVenue;
  party: number;
  setParty(party: number): void;
  /** The day on screen, always written with its name: midnight does not move it. */
  date: DateKey;
  setDate(date: DateKey): void;
  today: DateKey;
  slots: readonly Slot[] | null;
  /** There is something to choose on this day. */
  some: boolean;
  open: boolean;
  /** Still looking for the nearest day with a free table. */
  looking: boolean;
  /** The nearest day found by itself. */
  near: DateKey;
  /** The chosen hour. Nobody has to choose: at first it is the nearest free one. */
  slot: Slot | null;
  /** The hours on screen still belong to the day, or the number of people, from before. */
  settling: boolean;
  setTime(time: string | null): void;
  error: unknown;
  again(): void;
  busy: boolean;
  problem: ReturnType<typeof useProblem>;
  /** The booking that stands in the way. */
  other: Id | null;
  book(more: { name: string; phone?: string; note?: string }): Promise<Id | null>;
  /** The name of the account, asked for (with the account itself) when it is missing. `null` = no account, or no name in it. */
  whoAmI(): Promise<string | null | undefined>;
}

export const isFree = (slot: Slot): boolean => slot.state !== 'full';
const minutes = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
/** The hour that was there, or the closest one that is free. Without a wish the first. */
function closest(slots: readonly Slot[], wish: string | undefined): Slot | null {
  const free = slots.filter(isFree);
  if (wish === undefined) return free[0] ?? null;
  const far = (slot: Slot) => Math.abs(minutes(slot.time) - minutes(wish));
  return free.reduce<Slot | null>((best, one) => (best && far(best) <= far(one) ? best : one), null);
}

export function useTable(venue: BookedVenue, start: { date?: DateKey; party?: number; time?: string | null; instead?: Id } = {}): Table {
  const t = useT(copy);
  const today = venueToday(data.serverNow(), venue.timezone);
  const max = venue.booking.maxParty;
  const [party, setParty] = useState(Math.min(start.party ?? DEFAULT_PARTY, max));
  const [chosen, setChosen] = useState<DateKey | null>(start.date ?? null);
  const [near, setNear] = useState(today);
  /** `undefined`: whatever is nearest. `null`: somebody has taken the hour, so now it has to be chosen. */
  const [time, setTime] = useState<string | null | undefined>(start.time ?? undefined);
  /** The booking that is being moved. `null` again once it is gone. */
  const old = useRef<Id | null>(start.instead ?? null);
  const cancel = useMutation('bookings.cancel');
  const date = chosen ?? near;
  const answer = useQuery('bookings.slots', { venueId: venue.id, date, party }, { keepPrevious: chosen !== null });
  const create = useMutation('bookings.create', { reason: 'booking' });
  const problem = useProblem(create.error, data.serverNow());
  const sending = useRef(false);

  const slots = answer.status === 'ready' ? answer.data.slots : null;
  const some = Boolean(slots?.some(isFree));
  const last = addDays(today, LOOK_DAYS) < venue.booking.lastDate ? addDays(today, LOOK_DAYS) : venue.booking.lastDate;
  const looking = chosen === null && slots !== null && !some && date < last;
  useEffect(() => {
    if (looking) setNear(addDays(date, 1));
  }, [looking, date]);

  // While a new answer is on its way the old hours stay on screen, but nothing is booked from them.
  const asked = `${date} ${party}`;
  const [settled, setSettled] = useState({ asked, slots });
  if (slots !== settled.slots) setSettled({ asked, slots });
  const settling = settled.asked !== asked;

  const slot = slots && time !== null ? closest(slots, time) : null;
  const other = isApiError(create.error, 'conflict') ? (create.error.details.id ?? null) : null;

  return {
    venue, party, date, today, slots, some, looking, near, slot, settling, problem, other,
    open: answer.status === 'ready' && answer.data.open,
    error: answer.status === 'error' ? answer.error : null,
    again: answer.refetch,
    busy: create.busy,
    setParty(next) {
      create.reset();
      setParty(next);
      if (chosen === null) setNear(today);
    },
    setDate(next) {
      create.reset();
      // Another day, the same hour.
      setTime(slot?.time);
      setChosen(next);
    },
    setTime(next) {
      create.reset();
      setTime(next);
    },
    whoAmI: () => requireSession(() => data.session()?.me?.name.trim() || null, 'booking'),
    async book(more) {
      if (!slot || settling || sending.current) return null;
      sending.current = true;
      const wish = { venueId: venue.id, date, time: slot.time, party, ...more };
      let done = await create.run(wish);
      // Moving a booking: the new one comes first. Only when the old one stands in its way does the old one go before it.
      const instead = old.current;
      if (instead && !done.ok && ((isApiError(done.error, 'conflict') && done.error.details.id === instead) || isApiError(done.error, 'limit'))) {
        const gone = await cancel.run({ bookingId: instead });
        if (gone.ok) {
          old.current = null;
          done = await create.run(wish);
          if (!done.ok) say(t('oldGone'), { urgent: true });
        }
      } else if (instead && done.ok) {
        old.current = null;
        const gone = await cancel.run({ bookingId: instead });
        if (!gone.ok) say(t('oldStays'), { urgent: true });
      }
      sending.current = false;
      if (done.ok) {
        rememberBooking(done.value);
        feel(done.value.status === 'confirmed' ? 'zgoda' : 'klocek');
        return done.value.id;
      }
      if (!done.error) return null;
      feel('odmowa');
      if (isApiError(done.error, 'full')) {
        // The hour is gone: back to the hours that are really free.
        setTime(null);
        create.reset();
        say(t('faster'), { urgent: true });
        answer.refetch();
      }
      return null;
    },
  };
}

export const showBooking = (bookingId: Id, morph?: { id: string; rect: { x: number; y: number; width: number; height: number } }): void =>
  void router.push('guest.booking', { bookingId }, morph ? { morph } : {});
