/** The answers to a booking, the same from „Dziś”, from the day and from an opened booking. */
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

export function useAnswers(venueId: Id): Answers {
  const t = useT(copy);
  const set: SetStatus = useMutation('biz.bookings.setStatus', {
    onError: (error) => {
      const late = isApiError(error, 'conflict') || (isApiError(error, 'not_allowed') && error.details.reason === 'state');
      say(late ? t('changed') : describeError(error).title, { urgent: true, at: 'top' });
      // Another pair of hands was faster: show what is true now.
      if (late) data.refreshAll();
    },
  });
  const run = async (booking: BizBooking, status: BizBooking['status'], reason?: string) =>
    (await set.run({ venueId, bookingId: booking.id, status, ...(reason && { reason }) })).ok;

  const cancel = async (booking: BizBooking) => {
    const why = await sheets.ask('biz-reason', { what: 'cancel' });
    return why ? run(booking, 'cancelled', why.text) : false;
  };
  const accept = async (booking: BizBooking) => {
    const done = await run(booking, 'confirmed');
    if (done) say(`${t('accepted')}, ${booking.time}`, { at: 'top', tone: 'yes', action: t('takeBack'), undo: () => void cancel(booking) });
    return done;
  };
  return {
    busy: set.busy,
    accept,
    cancel,
    async decline(booking) {
      const why = await sheets.ask('biz-reason', { what: 'decline' });
      if (!why || !(await run(booking, 'declined', why.text))) return false;
      say(`${t('declined')}, ${booking.time}`, {
        at: 'top', action: t('acceptAnyway'),
        undo: () => void run(booking, 'confirmed').then((ok) => ok && feel('cofnij')),
      });
      return true;
    },
    mark: (booking, status) => run(booking, status),
  };
}
