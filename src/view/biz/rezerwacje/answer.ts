/** The answers to a booking, the same from „Dziś”, from the day and from an opened booking. */
import { useRef } from 'react';
import type { BizBooking, Id } from '../../api/contract';
import { data, describeError, isApiError, useMutation, type Mutation } from '../../api';
import { useT } from '../../i18n/core';
import { feel, say } from '../../kit';
import { sheets } from '../../shell/app';
import { copy } from './copy';

type SetStatus = Mutation<'biz.bookings.setStatus'>;

export interface Answers {
  busy: boolean;
  /** All of them: true when the server said yes, false when nothing changed. */
  accept(booking: BizBooking): Promise<boolean>;
  decline(booking: BizBooking): Promise<boolean>;
  cancel(booking: BizBooking): Promise<boolean>;
  mark(booking: BizBooking, status: 'arrived' | 'no_show'): Promise<boolean>;
}

/** @param place the upper edge of the card that is being answered: what came of it is said right above it. */
export function useAnswers(venueId: Id, place?: () => number | undefined): Answers {
  const t = useT(copy);
  const over = useRef<number>(undefined);
  const set: SetStatus = useMutation('biz.bookings.setStatus', {
    onError: (error) => {
      const late = isApiError(error, 'conflict') || (isApiError(error, 'not_allowed') && error.details.reason === 'state');
      say(late ? t('changed') : describeError(error).title, { urgent: true, over: over.current });
      // Another pair of hands was faster: show what is true now.
      if (late) data.refreshAll();
    },
  });
  const run = async (booking: BizBooking, status: BizBooking['status'], reason?: string) =>
    (await set.run({ venueId, bookingId: booking.id, status, ...(reason && { reason }) })).ok;

  /** Taking back a yes calls the booking off as well: the guest has already read it, so they are told why. */
  const cancel = async (booking: BizBooking, what: 'cancel' | 'undo' = 'cancel') => {
    const why = await sheets.ask('biz-reason', { what });
    return why ? run(booking, 'cancelled', why.text) : false;
  };
  const accept = async (booking: BizBooking) => {
    over.current = place?.();
    const done = await run(booking, 'confirmed');
    if (done) say(`${t('accepted')}, ${booking.time}`, { tone: 'yes', over: over.current, undo: () => void cancel(booking, 'undo') });
    return done;
  };
  return {
    busy: set.busy,
    accept,
    cancel: (booking) => cancel(booking),
    async decline(booking) {
      over.current = place?.();
      const why = await sheets.ask('biz-reason', { what: 'decline' });
      if (!why || !(await run(booking, 'declined', why.text))) return false;
      say(`${t('declined')}, ${booking.time}`, {
        over: over.current,
        action: t('acceptAnyway'),
        undo: () => void run(booking, 'confirmed').then((ok) => ok && feel('cofnij')),
      });
      return true;
    },
    mark: (booking, status) => run(booking, status),
  };
}
