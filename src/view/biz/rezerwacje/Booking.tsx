import { useState } from 'react';
import type { BizBooking, BookingStatus, Id } from '../../api/contract';
import { data, describeError, useMutation, useQuery } from '../../api';
import { BOOKING, TEXT } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { open } from '../../feel/bridge';
import { Area, Block, Button, Empty, feel, Line, Pair, say, Stack, Text, Wait, Word } from '../../kit';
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
  if (day.status === 'loading' || !venueId) return <Wait blocks={[1.5, 1]} height={320} />;
  if (day.status === 'error') return <Trouble error={day.error} onAgain={day.refetch} height={320} />;
  const booking = day.data.bookings.find(({ id }) => id === params.bookingId);
  if (!booking) return <Empty height={300} title={t('gone')} next={{ name: words.buttons.close, onPress: () => close() }} />;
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
    <Stack>
      <Block tone="number" height={238} pad="18px 20px">
        <Text as="h2" lines={2} style={{ paddingRight: 60, minHeight: 50 }}>{booking.name}</Text>
        <Word valign="middle">{booking.time}</Word>
        <Pair><span>{t('people', { count: booking.party })}</span><span>{words.bizBooking[booking.status]}</span></Pair>
      </Block>
      {booking.note ? <Block tone="card" grow={0} radius={30}><Text kind="quote" read>{booking.note}</Text></Block> : null}
      {reason ? <Block grow={0} radius={30}><Text kind="small">{reason}</Text></Block> : null}
      {can('arrived') || can('no_show') ? (
        <Line height={112}>
          {can('no_show') ? <Block tone="no" onPress={() => finish(answers.mark(booking, 'no_show'), 'odmowa')} disabled={answers.busy}><Word align="middle" valign="middle">{t('missed')}</Word></Block> : null}
          {can('arrived') ? <Block tone="yes" grow={1.5} onPress={() => finish(answers.mark(booking, 'arrived'), 'zgoda')} disabled={answers.busy}><Word align="middle" valign="middle">{t('came')}</Word></Block> : null}
        </Line>
      ) : null}
      {can('declined') || (can('confirmed') && booking.status === 'pending') ? (
        <Line height={112}>
          <Block tone="no" onPress={() => finish(answers.decline(booking), 'odmowa')} disabled={answers.busy}><Word align="middle" valign="middle">{t('decline')}</Word></Block>
          <Block tone="yes" onPress={() => finish(answers.accept(booking), 'zgoda')} disabled={answers.busy}><Word align="middle" valign="middle">{t('accept')}</Word></Block>
        </Line>
      ) : null}
      {booking.status === 'declined' && can('confirmed') ? <Button busy={answers.busy} onPress={() => finish(answers.accept(booking), 'zgoda')}>{t('acceptAnyway')}</Button> : null}
      {early !== null && early > data.serverNow() && can('cancelled') ? <Text kind="note" style={{ padding: '6px 16px' }}>{t('cameFrom', { time: f.moment(new Date(early).toISOString(), { now: data.serverNow() }) })}</Text> : null}
      <Line height={76}>
        {can('cancelled') ? <Block tone="block" radius={34} pad="14px 18px" onPress={() => finish(answers.cancel(booking), 'odmowa')} disabled={answers.busy}><Word align="middle" valign="middle">{t('cancel')}</Word></Block> : null}
        {phone ? <Block tone="active" radius={34} pad="14px 18px" label={`${t('call')}, ${phone}`} onPress={() => void open.phone(phone)}><Word align="middle" valign="middle">{t('call')}</Word></Block> : null}
      </Line>
      <Area label={t('note')} tone="card" value={note} onChange={setNote} max={TEXT.bookingNote} rows={1} />
      {note.trim() !== (booking.staffNote ?? '') ? <Button busy={save.busy} onPress={() => void save.run({ venueId, bookingId: booking.id, staffNote: note.trim() })}>{t('saveNote')}</Button> : null}
    </Stack>
  );
}
