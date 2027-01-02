/** „Stolik na dziś”: a table seen from above. Swipe it to another place, sit people down, touch an hour and ask. */
import { memo, useMemo, useState } from 'react';
import { data, requireSession, useProblem, useQuery } from '../../api';
import type { Id, Slot } from '../../api/contract';
import { Button, feel, Icon, Pasek, Pietro, PodpisLokalu, say, Stol, TextButton, useAct, Wait } from '../../kit';
import { open as phone } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { kindText } from '../../i18n/kind';
import { router, sheets } from '../../shell/app';
import type { City } from './data';
import { openVenue } from './rows';
import { words } from './words';

const PLACES = 6;
const HOURS = 5;
const CALLS = 3;
const free = ({ state }: Slot) => state !== 'full';

export const TableFloor = memo(function TableFloor({ city, hue, start }: { city: City; hue: number; start: Id | null }) {
  const t = useT(words);
  const f = useFormat();
  const locale = useLocale();
  const { venues, today, town } = city;
  // The place from the first screen comes first when it takes guests.
  const tables = useMemo(() => {
    const all = venues.filter(({ takesBookings }) => takesBookings);
    const first = all.find(({ id }) => id === start);
    return (first ? [first, ...all.filter((venue) => venue !== first)] : all).slice(0, PLACES);
    // Which one is first is settled once: a carousel moved above must not move the tables under a finger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [venues]);
  const [chosen, setChosen] = useState<Id | null>(null);
  const [people, setPeople] = useState(2);
  const [time, setTime] = useState<string | null>(null);
  const [asked, setAsked] = useState<{ id: Id; venue: Id } | null>(null);
  const at = Math.max(0, tables.findIndex(({ id }) => id === chosen));
  const venue = tables[at];
  const slots = useQuery('bookings.slots', { venueId: venue?.id ?? '', date: today, party: people }, { enabled: Boolean(venue), keepPrevious: false });
  const problem = useProblem(slots.error);
  const all = (slots.data?.slots ?? []).filter(free);
  const from = Math.max(0, Math.min(all.findIndex((slot) => slot.time === time) - 2, all.length - HOURS));
  const hours = all.slice(from, from + HOURS);
  const slot = all.find((one) => one.time === time) ?? null;
  const more = (id: Id) => void sheets.ask('book', { venueId: id, date: today }).then((booked) => booked && router.push('guest.booking', { bookingId: booked.bookingId }));
  const ask = useAct(async () => {
    if (!venue || !slot) return false;
    const me = await requireSession(() => data.call('session.get', {}), 'booking');
    if (me === undefined) return false;
    const name = me.me?.name?.trim();
    if (!name) {
      more(venue.id);
      return false;
    }
    const done = await data.write('bookings.create', { venueId: venue.id, date: today, time: slot.time, party: people, name }, { reason: 'booking' });
    if (done.ok) setAsked({ id: done.value.id, venue: venue.id });
    else if (done.error?.code === 'conflict') {
      say(t('taken'), { urgent: true });
      setTime(null);
      slots.refetch();
    }
    return done;
  }, { busy: t('asking'), done: t('askedShort') });

  if (!venue) {
    const calls = venues.filter(({ kind, open }) => kind === 'restaurant' && open.open).slice(0, CALLS);
    if (!calls.length && city.listed) return null;
    return (
      <Pietro hue={hue} title={t('table')} full={false} id="table" edge="steps">
        <p className="od-lead">{t(city.listed ? 'tableCall' : 'noTables')}</p>
        {calls.map((one) => <button key={one.id} type="button" className="od-line" data-press="" onClick={() => { feel('dotyk'); void call(one.id); }}><PodpisLokalu venue={one} size={38} note={f.open(one.open, { timeZone: town.timezone })} /><Icon name="phone" size={19} /></button>)}
      </Pietro>
    );
  }
  const mine = asked?.venue === venue.id ? asked : null;
  return (
    <Pietro hue={hue} title={t('table')} full={false} id="table" edge="steps">
      <Stol label={t('tableIn', { name: venue.name })} people={people} onPeople={setPeople} max={8} tables={tables.map(({ id, cover, kind }) => ({ id, picture: cover, kind }))} at={at}
        onAt={(next) => { setChosen(tables[next]?.id ?? null); setTime(null); }}>
        <b>{slot ? f.time(slot.time) : t('pickHour')}</b>{slot ? ', ' : ' '}{t('company', { count: people })}
      </Stol>
      <button type="button" className="od-line" data-press="" aria-label={t('enterNamed', { name: venue.name })} onClick={(event) => { feel('dotyk'); openVenue(venue)({ point: { x: event.clientX, y: event.clientY }, rect: event.currentTarget.getBoundingClientRect() }); }}>
        <PodpisLokalu venue={venue} size={40} note={[kindText(venue, locale), venue.district].filter(Boolean).join(' · ')} /><Icon name="next" size={16} weight={2.6} />
      </button>
      <div className="od-hours">
        {slots.status === 'loading' ? <Wait blocks={[[1, 1, 1, 1, 1]]} height={50} />
          : slots.status === 'error' ? <p className="od-lead">{problem?.title} <TextButton onPress={slots.refetch}>{t('again')}</TextButton></p>
          : hours.length ? <Pasek key={venue.id} label={t('times')} height={50} even value={slot?.time ?? null} onChange={setTime} options={hours.map((one) => ({ id: one.time, name: f.time(one.time) }))} />
          : <p className="od-lead">{t('noTable')}</p>}
      </div>
      {mine ? <Button icon="check" onPress={(press) => router.push('guest.booking', { bookingId: mine.id }, press)}>{t('askedSee')}</Button>
        : hours.length ? <Button act={ask} disabled={!slot}>{slot ? t('ask') : t('pickHour')}</Button> : null}
      <TextButton onPress={() => more(venue.id)}>{t('otherDay')}</TextButton>
    </Pietro>
  );

  async function call(id: Id): Promise<void> {
    try {
      const { phone: number } = await data.call('venues.get', { venueId: id });
      if (number) await phone.phone(number);
      else router.push('guest.venue', { venueId: id });
    } catch {
      say(t('callFailed'), { urgent: true });
    }
  }
});
