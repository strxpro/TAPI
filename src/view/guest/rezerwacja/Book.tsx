/**
 * A table: the ticket is filled in already (two people, the nearest free hour), so one touch is enough. The rows under it change it,
 * and it shows every change. Once it is taken the stub comes off. The rest (phone, a note) waits one touch deeper.
 */
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { data, useProblem, useQuery, useSession } from '../../api';
import { BOOKING, TEXT } from '../../config/business';
import { open as phone } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { calm } from '../../motion';
import { Area, Button, Days as AllDays, feel, Field, PinShape, PodpisLokalu, SheetHead, Text, TextButton, Times, useAct, Wait } from '../../kit';
import { afterCalm } from '../../shell/calm';
import type { SheetProps } from '../../shell/sheets';
import type { BookingStatus } from '../../api/contract';
import type { Barwa } from '../../theme';
import { Leaf } from '../lokal/Leaf';
import { Trouble } from '../lokal/parts';
import '../lokal/lokal.css';
import { Bilet, TEAR_MS } from './Bilet';
import { copy } from './copy';
import { draftFor, dropDraft, type TableDraft } from './draft';
import { knownBooking } from './known';
import { addDays, showBooking, useTable, type BookedVenue, type Table } from './table';
import './rezerwacja.css';

/** The days that are seen while the sheet comes up. The two months after them are hung once it stands. */
const SOON = 9;
const REST_MS = 420;
/** Two months of buttons: hung again only when the day is another one, not after every touch of the rows around them. */
const Days = memo(AllDays, (a, b) => a.value === b.value && a.days === b.days && a.label === b.label);

/** More pins than this do not fit on the ticket: the number stands there anyway. */
const PINS = 8;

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

type Whole = BookedVenue & Extract<Barwa, object>;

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
  /** What has been booked: from now on the ticket says this, whatever happens to the hours. */
  const [taken, setTaken] = useState<{ status: BookingStatus; time: string } | null>(null);
  const closing = useRef(0);
  useEffect(() => () => clearTimeout(closing.current), []);
  const { slot, slots, party, date, today, problem } = table;
  const { lastDate, maxParty } = venue.booking;
  const [later, setLater] = useState(false);
  useEffect(() => afterCalm(() => setLater(true), REST_MS), []);
  const end = later ? lastDate : addDays(date, SOON);
  const days = useMemo(() => {
    const all = [];
    for (let day = today; day <= lastDate && day <= end && all.length <= BOOKING.daysAhead; day = addDays(day, 1)) all.push({ date: day });
    return all;
  }, [today, lastDate, end]);
  const turn = useRef(table.setDate);
  turn.current = table.setDate;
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
    if (!bookingId) return false;
    const made = knownBooking(bookingId);
    setTaken({ status: made?.status ?? 'pending', time: made?.time ?? slot?.time ?? '' });
    closing.current = window.setTimeout(() => done(bookingId), calm() ? 0 : TEAR_MS);
    return true;
  }, { busy: t('asking'), done: t('asked') });

  const people = t('people', { count: party });
  const day = f.day(date, { timeZone: venue.timezone, now: data.serverNow() });
  const hour = taken?.time ?? slot?.time;
  /** The booking that is being moved still stands on the ticket as it was. */
  const same = Boolean(draft?.instead) && date === draft?.date && party === draft.party && slot?.time === draft.time;
  // The hours did not come: the reason stands in their place and the big button asks again.
  const lost = useProblem(table.error, data.serverNow());
  return (
    <Leaf hue={venue} className="b-sheet">
      <h1 className="k-sr">{t(draft?.instead ? 'change' : 'table')}</h1>
      <div className="b-ticket" role="status">
        <Bilet size="big" torn={taken !== null} stub={<><small>{day}</small><b key={hour} className="k-pop" data-none={hour ? undefined : ''}>{hour ? f.time(hour) : '–'}</b></>}>
          <b>{venue.name}</b>
          <small>{party <= PINS ? <span className="bilet-people" aria-hidden="true">{Array.from({ length: party }, (_, i) => <PinShape key={i} size={17} />)}</span> : null}{taken ? t(taken.status === 'confirmed' ? 'sure' : 'waits') : people}</small>
        </Bilet>
      </div>
      {draft?.instead ? <Text kind="small">{t('changeText')}</Text> : null}
      <div>
        <p className="b-howmany" aria-hidden="true">{t('howMany')}</p>
        <Heads label={t('howMany')} value={party} max={maxParty} onChange={table.setParty} say={(count) => t('people', { count })} />
      </div>
      {party >= maxParty && venue.phone ? <Button look="soft" size="small" icon="phone" onPress={() => void phone.phone(venue.phone ?? '')}>{t('morePeople')}</Button> : null}
      <Days key={date0 ?? table.near} label={t('day')} days={days} today={today} value={date} onChange={(next) => turn.current(next)} />
      <div className="b-hours">
        {lost ? <p className="l-none" role="alert"><b>{lost.title}.</b> {lost.body}</p>
          : !slots || table.looking ? <Wait blocks={[[1, 1, 1, 1], [1, 1, 1, 1]]} height={106} />
            : table.some ? <Times label={t('hour')} columns={4} value={slot?.time ?? null} onChange={table.setTime} times={slots.map(({ time, state }) => ({ time, disabled: state === 'full' }))} />
              : <p className="l-none">{slots.length || table.open ? t('fullDay') : t('closedDay')}</p>}
      </div>
      {more ? (
        <div className="l-own-more k-quick">
          <Field label={t('name')} autoComplete="given-name" maxLength={TEXT.bookingName} value={written} onChange={setName} error={missing ? w.fields.required : problem?.fields.name} />
          <Field label={t('phone')} type="tel" inputMode="tel" autoComplete="tel" value={number} onChange={setNumber} hint={t('phoneHint')} error={problem?.fields.phone} />
          <Area label={t('note')} value={note} onChange={setNote} max={TEXT.bookingNote} rows={1} error={problem?.fields.note} />
        </div>
      ) : <div className="b-more"><TextButton onPress={() => setMore(true)}>{t('addMore')}</TextButton></div>}
      <Refused table={table} />
      <div className="sheet-foot">
        {lost ? <Button icon="refresh" onPress={table.again}>{w.buttons.retry}</Button>
          : <Button icon="calendar" act={send} disabled={!slot || table.settling || same}>{same ? t('changeFirst') : slot ? t('bookAt', { day, time: f.time(slot.time) }) : !slots || table.looking ? t('table') : t(table.some ? 'pickHour' : 'pickDay')}</Button>}
      </div>
    </Leaf>
  );
}

/** Every number of people is one touch away; a long row goes under the finger. */
function Heads({ label, value, max, onChange, say }: { label: string; value: number; max: number; onChange(next: number): void; say(count: number): string }) {
  return (
    <div className="b-heads" role="radiogroup" aria-label={label}>
      {Array.from({ length: max }, (_, i) => i + 1).map((count) => (
        <button
          key={count} type="button" role="radio" data-press="" aria-checked={count === value} aria-label={say(count)}
          onClick={() => {
            if (count === value) return;
            feel('klocek');
            onChange(count);
          }}
        >{count}</button>
      ))}
    </div>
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
