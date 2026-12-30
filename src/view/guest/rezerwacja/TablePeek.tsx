import { useState } from 'react';
import { data } from '../../api';
import type { Id, Slot } from '../../api/contract';
import { open as phone } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Line, Stepper, Text, Times, Wait, Word } from '../../kit';
import { sheets } from '../../shell/app';
import { copy } from './copy';
import { addDays, isFree, showBooking, useTable, type BookedVenue, type Table } from './table';
import './rezerwacja.css';

const SHOWN = 5;
const EVENING = '17:00';

/** The five hours most people want: the next ones today, the evening on another day. */
function nearest(slots: readonly Slot[], isToday: boolean): Slot[] {
  const free = slots.filter(isFree);
  if (isToday || free.length <= SHOWN) return free.slice(0, SHOWN);
  const evening = free.findIndex(({ time }) => time >= EVENING);
  const from = evening < 0 ? free.length - SHOWN : Math.min(evening, free.length - SHOWN);
  return free.slice(from, from + SHOWN);
}

/** Choosing a table inside the page of a venue: open, touch an hour, book. */
export function TablePeek({ venue, onBooked }: { venue: BookedVenue; onBooked(): void }) {
  const table = useTable(venue);
  const show = (bookingId: Id) => {
    showBooking(bookingId);
    onBooked();
  };
  return table.slot ? <Chosen table={table} onBooked={show} /> : <Hours table={table} onBooked={show} />;
}

function Hours({ table, onBooked }: { table: Table; onBooked(bookingId: Id): void }) {
  const t = useT(copy);
  const { venue, party, date, today, slots } = table;
  const all = () => {
    void sheets.ask('book', { venueId: venue.id, date }).then((booked) => booked && onBooked(booked.bookingId));
  };
  const shown = slots ? nearest(slots, date === today) : [];
  const more = (slots?.filter(isFree).length ?? 0) > shown.length;
  const days = [
    { id: today, name: t('today') },
    { id: addDays(today, 1), name: t('tomorrow') },
  ];
  const known = days.some(({ id }) => id === date);
  return (
    <div className="b-peek">
      <Stepper label={t('howMany')} value={party} min={1} max={venue.booking.maxParty} onChange={table.setParty} text={t('people', { count: party })} />
      <div className="b-days" role="radiogroup" aria-label={t('day')}>
        {days.map(({ id, name }) => (
          <button key={id} type="button" role="radio" className="k-text k-small" data-press="" data-tone={id === date ? 'flip' : 'deep'} aria-checked={id === date} onClick={() => { feel('zatrzask'); table.setDate(id); }}>{name}</button>
        ))}
        <button type="button" role="radio" className="k-text k-small" data-press="" data-tone={known ? 'deep' : 'flip'} aria-checked={!known} aria-label={known ? t('otherDay') : undefined} onClick={() => { feel('dotyk'); all(); }}>
          {known ? t('other') : <DayName date={date} table={table} />}
        </button>
      </div>
      {table.error ? <Say table={table} text={null} />
        : !slots || table.looking ? <Wait blocks={[[1, 1, 1], [1, 1, 1]]} tone="deep" />
          : !table.some ? <Say table={table} text={slots.length || table.open ? t('fullDay') : t('closedDay')} />
            : (
              <div className="b-hours">
                <Times label={t('hour')} value={null} onChange={table.setTime} times={shown.map(({ time }) => ({ time }))} />
                {more ? <button type="button" className="k-key k-text k-small" data-tone="tint" data-press="" onClick={() => { feel('dotyk'); all(); }}>{t('more')}</button> : null}
              </div>
            )}
      {party >= venue.booking.maxParty && venue.phone ? <button type="button" className="k-textbutton k-text k-note" onClick={() => void phone.phone(venue.phone ?? '')}>{t('morePeople')}</button> : null}
    </div>
  );
}

function DayName({ date, table }: { date: string; table: Table }) {
  const f = useFormat();
  return f.day(date, { timeZone: table.venue.timezone, now: data.serverNow() });
}

function Say({ table, text }: { table: Table; text: string | null }) {
  const w = glossary[useLocale()];
  return (
    <div className="b-say" role="alert">
      <Text kind="small">{text ?? w.errors.offline.title}</Text>
      {text ? null : <Button size="small" tone="flip" onPress={table.again}>{w.buttons.retry}</Button>}
    </div>
  );
}

/** One hour is left and it is the only number on the block. */
function Chosen({ table, onBooked }: { table: Table; onBooked(bookingId: Id): void }) {
  const t = useT(copy);
  const f = useFormat();
  const { slot, date, party, venue } = table;
  const [asking, setAsking] = useState(false);
  if (!slot) return null;
  const go = async () => {
    if (asking || table.busy) return;
    setAsking(true);
    const name = await table.whoAmI();
    setAsking(false);
    if (name === undefined) return;
    if (name === null) {
      const booked = await sheets.ask('book', { venueId: venue.id, date });
      if (booked) onBooked(booked.bookingId);
      return;
    }
    const bookingId = await table.book({ name });
    if (bookingId) onBooked(bookingId);
  };
  return (
    <div className="b-peek b-chosen">
      <Word valign="middle" align="middle" label={f.time(slot.time)}>{f.time(slot.time)}</Word>
      <Text kind="sub" align="middle" className="v-cap">{f.day(date, { timeZone: venue.timezone, now: data.serverNow() })}, {t('people', { count: party })}</Text>
      <Refused table={table} />
      <Line height={64}>
        <Button grow={0.8} tone="deep" onPress={() => { feel('cofnij'); table.setTime(null); }}>{t('otherHour')}</Button>
        <Button grow={1.2} tone="flip" busy={table.busy || asking} onPress={() => void go()}>{t('book')}</Button>
      </Line>
    </div>
  );
}

/** Why the venue or the rules said no, and the way out of it. */
export function Refused({ table }: { table: Table }) {
  const t = useT(copy);
  const { problem, other } = table;
  if (!problem) return null;
  return (
    <div className="b-say" role="alert">
      <Text kind="note">{problem.title}. {problem.body}</Text>
      {other ? <Button size="small" tone="deep" onPress={() => showBooking(other)}>{t('showOther')}</Button> : null}
    </div>
  );
}
