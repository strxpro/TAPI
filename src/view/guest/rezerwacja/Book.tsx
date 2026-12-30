/** Choosing a table: how many, which day, what time, done. The rest (phone, a note) waits one touch deeper. */
import { useEffect, useMemo, useState } from 'react';
import { data, useQuery, useSession } from '../../api';
import { BOOKING, TEXT } from '../../config/business';
import { open as phone } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Area, Button, Days, feel, Field, SheetHead, Stepper, Text, TextButton, Times, Wait } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { capital, Trouble } from '../lokal/parts';
import '../lokal/lokal.css';
import { copy } from './copy';
import { addDays, showBooking, useTable, type BookedVenue, type Table } from './table';
import './rezerwacja.css';

export default function Book({ params, close }: SheetProps<'book'>) {
  const t = useT(copy);
  const venue = useQuery('venues.get', { venueId: params.venueId });
  if (venue.status === 'loading') return <Wait blocks={[0.5, 0.7, 1.6]} />;
  if (venue.status === 'error') return <Trouble error={venue.error} onAgain={venue.refetch} what="thing" />;
  const { booking, phone: number, name } = venue.data;
  if (!booking) {
    return (
      <div className="v-sheet">
        <SheetHead title={t('table')} sub={name} />
        <Text>{t('noBooking')}</Text>
        {number ? <Button icon="phone" onPress={() => void phone.phone(number)}>{t('call')}</Button> : null}
      </div>
    );
  }
  return <Form venue={{ ...venue.data, booking }} start={params.date} done={(bookingId) => close({ bookingId })} />;
}

function Form({ venue, start, done }: { venue: BookedVenue; start: string | undefined; done(bookingId: string): void }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const table = useTable(venue, start);
  const mine = useSession()?.me?.name ?? '';
  const [name, setName] = useState<string | null>(null);
  const [number, setNumber] = useState('');
  const [note, setNote] = useState('');
  const [more, setMore] = useState(false);
  const [missing, setMissing] = useState(false);
  const [asking, setAsking] = useState(false);
  const { slot, slots, party, date, today, problem } = table;
  const days = useMemo(() => {
    const all = [];
    for (let day = today; day <= venue.booking.lastDate && all.length <= BOOKING.daysAhead; day = addDays(day, 1)) all.push({ date: day });
    return all;
  }, [today, venue.booking.lastDate]);
  const written = name ?? mine;
  useEffect(() => setMissing(false), [written]);
  // The server did not like one of the fields: they must be on screen with what is wrong.
  const wrong = Boolean(problem && Object.keys(problem.fields).length);
  useEffect(() => { if (wrong) setMore(true); }, [wrong]);

  const send = async () => {
    if (asking || table.busy) return;
    setAsking(true);
    const known = await table.whoAmI();
    setAsking(false);
    if (known === undefined) return;
    const who = (name ?? known ?? '').trim();
    if (!who) {
      feel('odmowa');
      setMore(true);
      return setMissing(true);
    }
    const bookingId = await table.book({ name: who, ...(number.trim() && { phone: number.trim() }), ...(note.trim() && { note: note.trim() }) });
    if (bookingId) done(bookingId);
  };

  return (
    <div className="v-sheet">
      <SheetHead title={t('table')} sub={venue.name} />
      <div className="v-card b-party"><Stepper label={t('howMany')} value={party} min={1} max={venue.booking.maxParty} onChange={table.setParty} text={t('people', { count: party })} /></div>
      {party >= venue.booking.maxParty && venue.phone ? <Button look="soft" size="small" icon="phone" onPress={() => void phone.phone(venue.phone ?? '')}>{t('morePeople')}</Button> : null}
      <Days key={start ?? 'near'} label={t('day')} days={days} today={today} value={date} onChange={table.setDate} />
      <div className="b-hours">
        {table.error ? <Trouble error={table.error} onAgain={table.again} what="thing" />
          : !slots || table.looking ? <Wait blocks={[[1, 1, 1, 1], [1, 1, 1, 1]]} height={106} />
            : table.some ? <Times label={t('hour')} columns={4} value={slot?.time ?? null} onChange={table.setTime} times={slots.map(({ time, state }) => ({ time, disabled: state === 'full' }))} />
              : <p className="v-none">{slots.length || table.open ? t('fullDay') : t('closedDay')}</p>}
      </div>
      {more ? (
        <div className="v-own-more k-quick">
          <Field label={t('name')} autoComplete="given-name" maxLength={TEXT.bookingName} value={written} onChange={setName} error={missing ? w.fields.required : problem?.fields.name} />
          <Field label={t('phone')} type="tel" inputMode="tel" autoComplete="tel" value={number} onChange={setNumber} hint={t('phoneHint')} error={problem?.fields.phone} />
          <Area label={t('note')} value={note} onChange={setNote} max={TEXT.bookingNote} rows={1} error={problem?.fields.note} />
        </div>
      ) : slot ? <div className="b-more k-quick"><TextButton onPress={() => setMore(true)}>{t('addMore')}</TextButton></div> : null}
      <Refused table={table} />
      <div className="b-go">
        <p className="b-sum" aria-live="polite">{slot ? <>{capital(f.date(date, 'weekday', { now: data.serverNow() }))}, <b>{f.time(slot.time)}</b> · {t('people', { count: party })}</> : t('pickHour')}</p>
        <Button busy={table.busy || asking} disabled={!slot} onPress={() => void send()}>{t('book')}</Button>
      </div>
    </div>
  );
}

/** Why the venue or the rules said no, and the way out of it. */
function Refused({ table: { problem, other } }: { table: Table }) {
  const t = useT(copy);
  if (!problem) return null;
  return (
    <div className="b-say" role="alert">
      <Text kind="small">{problem.title}. {problem.body}</Text>
      {other ? <Button size="small" look="soft" onPress={() => showBooking(other)}>{t('showOther')}</Button> : null}
    </div>
  );
}
