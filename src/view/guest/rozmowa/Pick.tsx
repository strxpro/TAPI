/** Choosing a place, a day and an hour, wherever a message needs one. */
import { useEffect, useMemo, useState } from 'react';
import type { DateKey, HHmm, Id, VenueCard, VenueRef } from '../../api/contract';
import { usePages, useQuery, useTown } from '../../api';
import { dateKey, useFormat, useT } from '../../i18n/core';
import { Empty, feel, Icon, Pasek, PodpisLokalu, SearchField, Wait } from '../../kit';
import { barwa } from '../../theme';
import { copy } from './copy';
import { serverNow, Trouble, useWords } from './parts';

/** A row with the sign and the name of a place. `on` shows that it is chosen; without it a touch is the answer. */
export function PlaceRow({ venue, note, on, onPress }: { venue: VenueRef; note?: string; on?: boolean; onPress(): void }) {
  return (
    <button type="button" className="t-pick" data-press="" aria-pressed={on} {...barwa(venue)} onClick={() => { feel(on ? 'dotyk' : 'wybor'); onPress(); }}>
      <PodpisLokalu venue={venue} size={42} {...(note && { note })} />
      <span className="t-tick">{on ? <Icon name="check" size={14} weight={3.2} /> : on === undefined ? <Icon name="next" size={16} weight={2.4} /> : null}</span>
    </button>
  );
}

/** Saved places first, then what is around; every letter narrows it down. */
export function Places({ chosen, onPick }: { /** Several may be chosen: whoever is on the list has a tick. */ chosen?: readonly Id[]; onPick(venue: VenueRef): void }) {
  const t = useT(copy);
  const f = useFormat();
  const words = useWords();
  const { town } = useTown();
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQ(typed.trim()), 220);
    return () => clearTimeout(timer);
  }, [typed]);
  const saved = useQuery('saves.list');
  const venues = usePages('venues.list', q ? { q } : { town: town.id }, { keepPrevious: true });
  const mine = q ? [] : (saved.data?.venues ?? []);
  // Friends choose here and nobody buys the first place: what is paid for stands at the end.
  const rest = [...(venues.data?.items ?? [])].sort((a, b) => Number(a.sponsored) - Number(b.sponsored)).filter(({ id }) => !mine.some((one) => one.id === id));
  const row = (venue: VenueCard) => <PlaceRow key={venue.id} venue={venue} note={[words.venueKinds[venue.kind], venue.distanceM === null ? venue.district : f.distance(venue.distanceM)].filter(Boolean).join(', ')} {...(chosen && { on: chosen.includes(venue.id) })} onPress={() => onPick(venue)} />;
  return (
    <>
      <SearchField label={t('findPlace')} clearLabel={t('close')} value={typed} onChange={setTyped} enterKeyHint="search" autoComplete="off" />
      {venues.status === 'loading' ? <Wait rows={5} /> : venues.status === 'error' ? <Trouble error={venues.error} onAgain={() => void venues.refetch()} /> : null}
      {mine.length ? <><h2 className="t-h">{t('savedPlaces')}</h2><div className="t-rows">{mine.map(row)}</div></> : null}
      {rest.length ? <>{q ? null : <h2 className="t-h">{t('nearPlaces')}</h2>}<div className="t-rows">{rest.map(row)}</div></> : null}
      {venues.status === 'ready' && !mine.length && !rest.length ? <Empty icon="search" title={t('nothingFound')}>{t('nothingFoundText')}</Empty> : null}
      {venues.hasMore ? <button type="button" className="t-morebtn" data-press="" disabled={venues.loadingMore} onClick={() => { feel('dotyk'); void venues.loadMore(); }}>{t('more')}<Icon name="down" size={16} weight={2.4} /></button> : null}
    </>
  );
}

const DAY = 86_400_000;
const two = (n: number): string => String(n).padStart(2, '0');
export const clockOf = (minutes: number): HHmm => `${two(Math.floor((((minutes % 1440) + 1440) % 1440) / 60))}:${two((((minutes % 1440) + 1440) % 1440) % 60)}`;

/** A day of the coming week. */
export function DayPick({ value, onChange }: { value: DateKey; onChange(day: DateKey): void }) {
  const t = useT(copy);
  const f = useFormat();
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => dateKey(serverNow() + i * DAY)), []);
  return (
    <Pasek
      label={t('pollWhen')} value={value} onChange={onChange} even height={50}
      options={days.map((day) => {
        const weekday = f.weekday((new Date(`${day}T12:00:00Z`).getUTCDay() || 7) as 1, 'short');
        const near = f.daysAway(day, { now: serverNow() }) < 2;
        return { id: day, name: near ? f.day(day, { now: serverNow() }) : f.date(day, 'short'), short: weekday, note: near ? f.date(day, 'short') : weekday };
      })}
    />
  );
}

/** A big clock between two buttons. A quarter of an hour at a time, five minutes when somebody is on the way. */
export function Zegar({ minutes, step = 15, least, most, onChange, note }: { minutes: number; step?: number; least?: number; most?: number; onChange(minutes: number): void; note?: string }) {
  const t = useT(copy);
  const f = useFormat();
  const move = (by: number) => {
    const next = Math.round((minutes + by) / step) * step;
    if ((least !== undefined && next < least) || (most !== undefined && next > most)) return void feel('opor');
    feel('przeskok');
    onChange(next);
  };
  return (
    <div className="t-clock">
      <button type="button" data-press="" aria-label={t('sooner')} aria-disabled={(least !== undefined && minutes - step < least) || undefined} onClick={() => move(-step)}><Icon name="minus" size={24} weight={2.4} /></button>
      <output aria-live="polite"><strong>{f.time(clockOf(minutes))}</strong>{note ? <small>{note}</small> : null}</output>
      <button type="button" data-press="" aria-label={t('later')} aria-disabled={(most !== undefined && minutes + step > most) || undefined} onClick={() => move(step)}><Icon name="plus" size={24} weight={2.4} /></button>
    </div>
  );
}
