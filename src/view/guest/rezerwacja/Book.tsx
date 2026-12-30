import { useEffect, useMemo, useState } from 'react';
import { data, useQuery, useSession } from '../../api';
import { BOOKING, TEXT } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { open as phone } from '../../feel/bridge';
import { Area, Block, Button, Days, Field, feel, Line, Stepper, Text, Times, toneFor, Wait, Word } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { Trouble } from '../lokal/parts';
import { copy } from './copy';
import { Refused } from './TablePeek';
import { addDays, useTable, type BookedVenue } from './table';
import './rezerwacja.css';

export default function Book({ params, close }: SheetProps<'book'>) {
  const t = useT(copy);
  const venue = useQuery('venues.get', { venueId: params.venueId });
  if (venue.status === 'loading') return <Wait blocks={[0.5, 0.7, 1.6]} height={480} />;
  if (venue.status === 'error') return <Trouble error={venue.error} onAgain={venue.refetch} what="thing" height={340} />;
  const { booking } = venue.data;
  if (!booking) {
    const number = venue.data.phone;
    return (
      <Block tone={toneFor(params.venueId)} height={300}>
        <Word heading={2} valign="middle" style={{ marginRight: 70 }}>{venue.data.name}</Word>
        <Text style={{ margin: '10px 0 16px' }}>{t('noBooking')}</Text>
        {number ? <Button tone="flip" onPress={() => void phone.phone(number)}>{t('call')}</Button> : null}
      </Block>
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
  const tone = toneFor(venue.id);

  const send = async () => {
    if (asking || table.busy) return;
    setAsking(true);
    const known = await table.whoAmI();
    setAsking(false);
    if (known === undefined) return;
    const who = (name ?? known ?? '').trim();
    if (!who) {
      feel('odmowa');
      return setMissing(true);
    }
    const bookingId = await table.book({ name: who, ...(number.trim() && { phone: number.trim() }), ...(note.trim() && { note: note.trim() }) });
    if (bookingId) done(bookingId);
  };

  return (
    <div className="v-sheet" data-tone={tone}>
      <Word heading={2} height={64} style={{ margin: '14px 74px 10px 14px' }}>{venue.name}</Word>
      {slot ? (
        <>
          <Block tone="tint" height={226} onPress={() => { feel('cofnij'); table.setTime(null); }} label={`${t('otherHour')}: ${f.time(slot.time)}`}>
            <Word valign="middle" align="middle">{f.time(slot.time)}</Word>
            <Text align="middle" className="v-cap" style={{ marginTop: 10 }}>{f.date(date, 'weekday', { now: data.serverNow() })}</Text>
            <Text align="middle" kind="small" style={{ marginTop: 4 }}>{t('people', { count: party })}</Text>
          </Block>
          <Field tone="tint" label={t('name')} autoComplete="given-name" maxLength={TEXT.bookingName} value={written} onChange={setName} error={missing ? w.fields.required : problem?.fields.name} />
          <Field tone="tint" label={t('phone')} type="tel" inputMode="tel" autoComplete="tel" value={number} onChange={setNumber} hint={t('phoneHint')} error={problem?.fields.phone} />
          <Area tone="tint" label={t('note')} value={note} onChange={setNote} max={TEXT.bookingNote} rows={1} error={problem?.fields.note} />
          <Refused table={table} />
          <Line height={76}><Button grow={1} tone="flip" busy={table.busy || asking} onPress={() => void send()}>{t('book')}</Button></Line>
        </>
      ) : (
        <>
          <Block tone="tint" grow={0} pad="12px 16px"><Stepper label={t('howMany')} value={party} min={1} max={venue.booking.maxParty} onChange={table.setParty} text={t('people', { count: party })} /></Block>
          <div className="b-daybox"><Days key={start ?? 'near'} label={t('day')} days={days} today={today} value={date} onChange={table.setDate} /></div>
          <Block tone="tint" grow={0} pad={10} style={{ minHeight: 190 }}>
            {table.error ? <Trouble tone="deep" error={table.error} onAgain={table.again} what="thing" height={300} />
              : !slots || table.looking ? <Wait blocks={[[1, 1, 1], [1, 1, 1]]} tone="deep" height={160} />
                : slots.length ? <Times label={t('hour')} value={null} onChange={table.setTime} times={slots.map(({ time, state }) => ({ time, disabled: state === 'full' }))} />
                  : null}
            {slots && !table.looking && !table.some ? <Text style={{ padding: 12 }}>{slots.length || table.open ? t('fullDay') : t('closedDay')}</Text> : null}
          </Block>
          {party >= venue.booking.maxParty && venue.phone ? <Button tone="tint" onPress={() => void phone.phone(venue.phone ?? '')}>{t('morePeople')}</Button> : null}
        </>
      )}
    </div>
  );
}
