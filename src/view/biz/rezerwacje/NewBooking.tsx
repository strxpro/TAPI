import { useState } from 'react';
import type { DateKey } from '../../api/contract';
import { data, describeError, isApiError, toVenueTime, useMutation, useProblem, useQuery } from '../../api';
import { BOOKING, TEXT } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Block, Button, Days, feel, Field, Line, say, Stack, Text, Word } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { router } from '../../shell/app';
import { TimeBlock, toMinutes, toTime } from '../dzis/TimeBlock';
import { useHere } from '../dzis/venue';
import { addDays, workday } from './Bookings';
import { copy } from './copy';
import { Dial } from './Dial';
import './rezerwacje.css';

/** The next full step from now, or the evening of another day. */
function firstTime(date: DateKey): string {
  const now = toVenueTime(data.serverNow());
  return date === now.date ? toTime(Math.ceil((toMinutes(now.time) + 1) / 30) * 30) : '18:00';
}

/** Somebody calls: how many, when, a name. Confirmed at once, the rest of the guests see fewer seats. */
export default function NewBooking({ params, close }: SheetProps<'biz-booking-new'>) {
  const t = useT(copy);
  const f = useFormat();
  const { id: venueId } = useHere();
  const today = workday();
  const [date, setDate] = useState(params.date < today ? today : params.date);
  const [time, setTime] = useState(() => firstTime(date));
  const [party, setParty] = useState(2);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const rules = useQuery('biz.bookings.settings', { venueId: venueId ?? '' }, { enabled: venueId !== null });
  const add = useMutation('biz.bookings.create', { onError: (error) => !isApiError(error, 'full') && !isApiError(error, 'invalid') && say(describeError(error).title, { urgent: true }) });
  const problem = useProblem(add.error, data.serverNow());
  const lacks = isApiError(add.error, 'full') ? party - add.error.details.left : 0;
  const plan = isApiError(add.error, 'not_allowed') && add.error.details.reason === 'plan';

  const send = async (overbook = false) => {
    if (!venueId) return;
    const done = await add.run({ venueId, date, time, party, name: name.trim(), ...(phone.trim() && { phone: phone.trim() }), ...(overbook && { overbook }) });
    if (!done.ok) return;
    feel('zgoda');
    say(`${t('saved')}, ${time}`);
    router.setParams<'biz.bookings'>(router.screen.key, { date });
    close();
  };
  const change = <T,>(set: (value: T) => void) => (value: T) => {
    if (add.error) add.reset();
    set(value);
  };

  return (
    <Stack>
      <Text as="h2" className="rz-pad">{f.date(date, 'weekday', { now: data.serverNow() })}</Text>
      <Days label={t('when')} today={today} value={date} onChange={change(setDate)} days={Array.from({ length: BOOKING.daysAhead }, (_, i) => ({ date: addDays(today, i) }))} />
      <Line height={204}>
        <TimeBlock value={time} onChange={change(setTime)} step={rules.data?.slotMin ?? 30} label={t('time')} title={t('time')} earlier={t('earlier')} later={t('later')} />
        <Dial tone="card" name={t('party')} value={party} onChange={change(setParty)} min={1} max={BOOKING.bounds.seats[1]} text={t('people', { count: party })} />
      </Line>
      <Field label={t('name')} tone="card" value={name} onChange={change(setName)} maxLength={TEXT.bookingName} autoComplete="off" enterKeyHint="next" error={problem?.fields.name} />
      <Field label={t('phone')} tone="card" type="tel" inputMode="tel" autoComplete="off" value={phone} onChange={change(setPhone)} error={problem?.fields.phone} />
      {problem?.fields.time ? <Text kind="note" style={{ padding: '0 22px' }}>{problem.fields.time}</Text> : null}
      {lacks > 0 ? (
        <Block tone="open" height={176} pad="14px 16px 12px">
          <Word valign="middle">{t('missing', { count: lacks })}</Word>
          <Button tone="flip" busy={add.busy} onPress={() => void send(true)}>{t('overbook')}</Button>
        </Block>
      ) : plan ? (
        <Button onPress={() => { close(); router.push('biz.plan'); }}>{t('plans')}</Button>
      ) : (
        <Button busy={add.busy} disabled={!name.trim()} onPress={() => void send()}>{t('save')}</Button>
      )}
    </Stack>
  );
}
