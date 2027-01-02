import { useState } from 'react';
import type { BizBooking, BookingStatus, Id } from '../../api/contract';
import { data, describeError, useMutation, useQuery } from '../../api';
import { BOOKING, TEXT } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { open } from '../../feel/bridge';
import { Area, Button, Empty, feel, Line, Person, say, SheetHead, Stack, Text, Wait, Word } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { Trouble, useHere } from '../dzis/venue';
import { useAnswers } from './answer';
import { copy } from './copy';
import './rezerwacje.css';

export default function Booking({ params, close }: SheetProps<'biz-booking'>) {
  const t = useT(copy);
  const words = glossary[useLocale()];
  const { id: venueId } = useHere();
  const day = useQuery('biz.bookings.list', { venueId: venueId ?? '', date: params.date }, { enabled: venueId !== null });
  if (day.status === 'loading' || !venueId) return <Wait blocks={[1.2, 0.7, 1]} />;
  if (day.status === 'error') return <Trouble error={day.error} onAgain={day.refetch} />;
  const booking = day.data.bookings.find(({ id }) => id === params.bookingId);
  if (!booking) return <Empty title={t('gone')} next={{ name: words.buttons.close, onPress: () => close() }} />;
  return <One venueId={venueId} booking={booking} close={close} />;
}

function One({ venueId, booking, close }: { venueId: Id; booking: BizBooking; close(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const answers = useAnswers(venueId);
  const [note, setNote] = useState(booking.staffNote ?? '');
  const save = useMutation('biz.bookings.setNote', { onSuccess: () => say(t('noteSaved')), onError: (error) => say(describeError(error).title) });
  const { next, phone } = booking;
  const can = (status: BookingStatus) => next.includes(status);
  const finish = (what: Promise<boolean>, touch: 'zgoda' | 'odmowa') => void what.then((ok) => {
    if (!ok) return;
    feel(touch);
    close();
  });
  const early = booking.status === 'confirmed' && !can('arrived') ? Date.parse(booking.startsAt) - BOOKING.arriveEarlyMin * 60_000 : null;
  const reason = booking.cancelledBy === 'guest' ? t('byGuest') : booking.reason;

  return (
    <Stack gap={14}>
      <SheetHead eyebrow={words.bizBooking[booking.status]} title={booking.name} action={booking.avatar ? <Person name={booking.name} avatar={booking.avatar} size={64} silent /> : undefined} />
      <div className="rz-when">
        <Word>{booking.time}</Word>
        <div>{t('people', { count: booking.party })}<small>{f.date(booking.date, 'weekday', { now: data.serverNow() })}{booking.source === 'manual' ? ` · ${t('manual').toLocaleLowerCase()}` : ''}</small></div>
      </div>
      {booking.note ? <p className="rz-said">{booking.note}</p> : null}
      {reason ? <Text kind="note">{reason}</Text> : null}
      {can('arrived') || can('no_show') ? (
        <Line>
          {can('no_show') ? <Button look="quiet" onPress={() => finish(answers.mark(booking, 'no_show'), 'odmowa')} disabled={answers.busy}>{t('missed')}</Button> : null}
          {can('arrived') ? <Button icon="check" onPress={() => finish(answers.mark(booking, 'arrived'), 'zgoda')} disabled={answers.busy}>{t('came')}</Button> : null}
        </Line>
      ) : null}
      {can('declined') || (can('confirmed') && booking.status === 'pending') ? (
        <Line>
          <Button look="quiet" onPress={() => finish(answers.decline(booking), 'odmowa')} disabled={answers.busy}>{t('decline')}</Button>
          <Button onPress={() => finish(answers.accept(booking), 'zgoda')} disabled={answers.busy}>{t('accept')}</Button>
        </Line>
      ) : null}
      {booking.status === 'declined' && can('confirmed') ? <Button busy={answers.busy} onPress={() => finish(answers.accept(booking), 'zgoda')}>{t('acceptAnyway')}</Button> : null}
      {early !== null && early > data.serverNow() && can('cancelled') ? <Text kind="note">{t('cameFrom', { time: f.moment(new Date(early).toISOString(), { now: data.serverNow() }) })}</Text> : null}
      {phone || can('cancelled') ? (
        <Line>
          {phone ? <Button look="ink" icon="phone" label={`${t('call')}, ${phone}`} onPress={() => void open.phone(phone)}>{t('call')}</Button> : null}
          {can('cancelled') ? <Button look="quiet" onPress={() => finish(answers.cancel(booking), 'odmowa')} disabled={answers.busy}>{t('cancel')}</Button> : null}
        </Line>
      ) : null}
      <Area label={t('note')} tone="card" value={note} onChange={setNote} max={TEXT.bookingNote} rows={1} />
      {note.trim() !== (booking.staffNote ?? '') ? <Button look="soft" busy={save.busy} onPress={() => void save.run({ venueId, bookingId: booking.id, staffNote: note.trim() })}>{t('saveNote')}</Button> : null}
    </Stack>
  );
}
