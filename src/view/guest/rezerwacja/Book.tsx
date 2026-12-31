/** Choosing a table: how many, which day, what time, done. The rest (phone, a note) waits one touch deeper. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { data, useProblem, useQuery, useSession } from '../../api';
import { BOOKING, TEXT } from '../../config/business';
import { open as phone } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { calm } from '../../motion';
import { Area, Button, Days, feel, Field, PodpisLokalu, SheetHead, Stepper, Stol, Text, TextButton, Times, useAct, Wait } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import type { Photo } from '../../api/contract';
import type { Barwa } from '../../theme';
import { Leaf } from '../lokal/Leaf';
import { onPlate } from '../lokal/plate';
import { Trouble } from '../lokal/parts';
import '../lokal/lokal.css';
import { copy } from './copy';
import { draftFor, dropDraft, type TableDraft } from './draft';
import { addDays, showBooking, useTable, type BookedVenue, type Table } from './table';
import './rezerwacja.css';

/** More chairs than this do not fit around one drawn table. */
const CHAIRS = 12;

export default function Book({ params, close }: SheetProps<'book'>) {
  const t = useT(copy);
  const venue = useQuery('venues.get', { venueId: params.venueId });
  const [draft] = useState(() => draftFor(params.venueId));
  useEffect(() => dropDraft, []);
  if (venue.status === 'loading') return <Wait blocks={[0.5, 0.7, 1.6]} />;
  if (venue.status === 'error') return <Trouble error={venue.error} onAgain={venue.refetch} what="thing" />;
  const { booking, phone: number } = venue.data;
  if (!booking) {
    return (
      <Leaf hue={venue.data}>
        <SheetHead title={t('table')} />
        <PodpisLokalu venue={venue.data} size={44} />
        <Text>{t('noBooking')}</Text>
        {number ? <Button icon="phone" onPress={() => void phone.phone(number)}>{t('call')}</Button> : null}
      </Leaf>
    );
  }
  return <Form venue={{ ...venue.data, booking }} start={params.date} draft={draft} done={(bookingId) => close({ bookingId })} />;
}

type Whole = BookedVenue & Extract<Barwa, object> & Parameters<typeof PodpisLokalu>[0]['venue'] & { cover: Photo | null };

function Form({ venue, start, draft, done }: { venue: Whole; start: string | undefined; draft: TableDraft | null; done(bookingId: string): void }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const date0 = start ?? draft?.date;
  const table = useTable(venue, { ...(date0 && { date: date0 }), ...(draft && { party: draft.party, time: draft.time, ...(draft.instead && { instead: draft.instead }) }) });
  const mine = useSession()?.me?.name ?? '';
  const [name, setName] = useState<string | null>(null);
  const [number, setNumber] = useState('');
  const [note, setNote] = useState('');
  const [more, setMore] = useState(false);
  const [missing, setMissing] = useState(false);
  const { slot, slots, party, date, today, problem } = table;
  const { lastDate, maxParty } = venue.booking;
  const days = useMemo(() => {
    const all = [];
    for (let day = today; day <= lastDate && all.length <= BOOKING.daysAhead; day = addDays(day, 1)) all.push({ date: day });
    return all;
  }, [today, lastDate]);
  const written = name ?? mine;
  useEffect(() => setMissing(false), [written]);
  // The server did not like one of the fields: they must be on screen with what is wrong.
  const wrong = Boolean(problem && Object.keys(problem.fields).length);
  useEffect(() => { if (wrong) setMore(true); }, [wrong]);

  const send = useAct(async () => {
    const known = await table.whoAmI();
    if (known === undefined) return false;
    const who = (name ?? known ?? '').trim();
    if (!who) {
      feel('odmowa');
      setMore(true);
      setMissing(true);
      return false;
    }
    const bookingId = await table.book({ name: who, ...(number.trim() && { phone: number.trim() }), ...(note.trim() && { note: note.trim() }) });
    if (bookingId) done(bookingId);
    return bookingId !== null;
  }, { busy: t('asking'), done: t('asked') });

  // Until an hour is chosen the big button would only stand on the hours. It is there when they are further down, and leads to them.
  const hours = useRef<HTMLDivElement>(null);
  const [inSight, setInSight] = useState(true);
  useEffect(() => {
    const watch = new IntersectionObserver((all) => setInSight((all.at(-1)?.intersectionRatio ?? 0) > 0.75), { threshold: [0, 0.75, 1] });
    if (hours.current) watch.observe(hours.current);
    return () => watch.disconnect();
  }, []);
  const toHours = () => hours.current?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
  /** The button comes up from below with the first hour, so the hours move up and the chosen one stays in sight. */
  const pickHour = (time: string) => {
    if (!slot) requestAnimationFrame(() => requestAnimationFrame(toHours));
    table.setTime(time);
  };

  const people = t('people', { count: party });
  // The hours did not come: the reason stands in their place and the big button asks again.
  const lost = useProblem(table.error, data.serverNow());
  return (
    <Leaf hue={venue} className="b-sheet">
      <SheetHead title={t(draft?.instead ? 'change' : 'table')} />
      <PodpisLokalu venue={venue} size={44} />
      {draft?.instead ? <Text kind="small">{t('changeText')}</Text> : null}
      {maxParty > CHAIRS ? <Stepper label={t('howMany')} value={party} min={1} max={maxParty} onChange={table.setParty} text={people} />
        : <Stol label={t('howMany')} height={192} people={party} onPeople={table.setParty} max={maxParty} tables={[{ id: venue.id, picture: onPlate(venue.cover), kind: venue.kind }]}><b key={party} className="k-pop">{people}</b></Stol>}
      {party >= maxParty && venue.phone ? <Button look="soft" size="small" icon="phone" onPress={() => void phone.phone(venue.phone ?? '')}>{t('morePeople')}</Button> : null}
      <Days key={date0 ?? 'near'} label={t('day')} days={days} today={today} value={date} onChange={table.setDate} />
      <div className="b-hours" ref={hours}>
        {lost ? <p className="l-none" role="alert"><b>{lost.title}.</b> {lost.body}</p>
          : !slots || table.looking ? <Wait blocks={[[1, 1, 1, 1], [1, 1, 1, 1]]} height={106} />
            : table.some ? <Times label={t('hour')} columns={4} value={slot?.time ?? null} onChange={pickHour} times={slots.map(({ time, state }) => ({ time, disabled: state === 'full' }))} />
              : <p className="l-none">{slots.length || table.open ? t('fullDay') : t('closedDay')}</p>}
      </div>
      {more ? (
        <div className="l-own-more k-quick">
          <Field label={t('name')} autoComplete="given-name" maxLength={TEXT.bookingName} value={written} onChange={setName} error={missing ? w.fields.required : problem?.fields.name} />
          <Field label={t('phone')} type="tel" inputMode="tel" autoComplete="tel" value={number} onChange={setNumber} hint={t('phoneHint')} error={problem?.fields.phone} />
          <Area label={t('note')} value={note} onChange={setNote} max={TEXT.bookingNote} rows={1} error={problem?.fields.note} />
        </div>
      ) : slot ? <div className="b-more k-quick"><TextButton onPress={() => setMore(true)}>{t('addMore')}</TextButton></div> : null}
      <Refused table={table} />
      {lost ? <div className="sheet-foot"><Button icon="refresh" onPress={table.again}>{w.buttons.retry}</Button></div>
        : slot ? <div className="sheet-foot"><Button icon="calendar" act={send}>{t('bookAt', { day: f.day(date, { timeZone: venue.timezone, now: data.serverNow() }), time: f.time(slot.time) })}</Button></div>
          : inSight ? null : <div className="sheet-foot"><Button look="soft" icon="calendar" onPress={toHours}>{t('pickHour')}</Button></div>}
    </Leaf>
  );
}

/** Why the venue or the rules said no, and the way out of it. */
function Refused({ table: { problem, other } }: { table: Table }) {
  const t = useT(copy);
  if (!problem) return null;
  return (
    <div className="b-say" role="alert">
      <Text kind="small"><b>{problem.title}.</b> {problem.body}</Text>
      {other ? <Button size="small" look="soft" onPress={() => showBooking(other)}>{t('showOther')}</Button> : null}
    </div>
  );
}
