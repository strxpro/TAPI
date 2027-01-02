/** A place and an event as a row or a card, filled from the data. The city, the search and the list of events use the same ones. */
import type { EventCard as EventData, StoryRing, VenueCard } from '../../api/contract';
import { useMutation } from '../../api';
import { EventCard, EventRow, feel, KIND_ICON, say, VenueRow, type IconName, type Press } from '../../kit';
import { useFormat, useLocale, useT, type Format } from '../../i18n/core';
import { glossary, type Glossary } from '../../i18n/glossary';
import { kindText } from '../../i18n/kind';
import { router } from '../../shell/app';
import { copy } from './copy';
import { Halo } from './Halo';
import { openEvent, rememberVenues } from './known';
import { words } from './words';

export const openVenue = (venue: VenueCard) => (press: Press): void => {
  rememberVenues([venue]);
  router.push('guest.venue', { venueId: venue.id }, press);
};
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** One message about saving at a time: the newest takes the place of the one before. */
let hush = (): void => undefined;

/** The bookmark. It fills when the server has answered, says where the thing went and gives the way back. */
export function useSave(type: 'venue' | 'event', item: { id: string; saved: boolean }): { busy: boolean; toggle(): void } {
  const w = glossary[useLocale()];
  const t = useT(words);
  const save = useMutation('saves.set', { reason: 'save' });
  const set = async (saved: boolean): Promise<void> => {
    const done = await save.run({ type, id: item.id, saved });
    if (!done.ok) {
      if (done.error) say(done.error.code === 'offline' ? w.errors.offline.title : w.errors.server.title, { urgent: true });
      return;
    }
    feel(done.value.saved ? 'zatrzask' : 'cofnij');
    // The server rings the day before an event that is saved. Too late for that = nothing is promised.
    hush();
    if (done.value.saved) hush = say(t(done.value.remindAt ? 'savedEvent' : 'savedSay'), { icon: 'bookmark', action: t('savedSee'), undo: () => router.push('guest.saved') });
    else hush = say(t('unsaved'), { undo: () => void set(true) });
  };
  return { busy: save.busy, toggle: () => void (save.busy || set(!item.saved)) };
}

export interface VenueLineProps {
  venue: VenueCard;
  turn?: number;
  /** The dish that was looked for: "Sernik, 18 zł". */
  dish?: string | null;
  onOpen?(press: Press): void;
  /** What its bookmark does, where taking it off must leave a trace in the list. */
  onSave?(): void;
}

export function VenueLine({ venue, turn, dish, onOpen, onSave }: VenueLineProps) {
  const t = useT(copy);
  const o = useT(words);
  const f = useFormat();
  const locale = useLocale();
  const w = glossary[locale];
  const save = useSave('venue', venue);
  const tags = [dish, venue.mine ? o('yours') : null, venue.isNew ? o('fresh') : null, venue.takesBookings ? o('bookOnline') : null].filter(Boolean) as string[];
  const open = f.open(venue.open);
  const away = venue.distanceM === null ? null : f.distance(venue.distanceM);
  const place = [venue.district, away].filter(Boolean).join(' · ') || null;
  return (
    <VenueRow
      id={venue.id} name={venue.name} photo={venue.cover} icon={KIND_ICON[venue.kind]} kind={kindText(venue, locale)} price={venue.priceLevel}
      rating={venue.rating && { average: venue.rating.average.toLocaleString(f.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), count: f.number(venue.rating.count, 0) }}
      open={{ text: open, now: venue.open.open }} place={place} ad={venue.sponsored ? w.legal.ad : null}
      sign={venue} halo={<Halo venue={venue} size={68} tall={71 / 68} line={3.5} gap={2} tap spot="list" />}
      note={tags.length ? tags.map((tag) => <span key={tag} className="k-tag">{tag}</span>) : null}
      label={[venue.name, ...tags, kindText(venue, locale), open, away, venue.sponsored ? w.legal.ad : null].filter(Boolean).join(', ')}
      morph={`venue-${venue.id}`} turn={turn} onPress={onOpen ?? openVenue(venue)}
      saved={venue.saved} onSave={onSave ?? save.toggle} saveLabel={t(venue.saved ? 'unsaveNamed' : 'saveNamed', { name: venue.name })}
    />
  );
}

/* ─────────────────────────────────────────────────────── what goes on in the city ── */

export const isOn = (event: Pick<EventData, 'startsAt' | 'endsAt'>, now: number): boolean =>
  Date.parse(event.startsAt) <= now && (event.endsAt === null || Date.parse(event.endsAt) > now);
export const eventPrice = (f: Format, event: Pick<EventData, 'priceGrosze' | 'currency'>, free: string): string | null =>
  event.priceGrosze === null ? null : event.priceGrosze === 0 ? free : f.money(event.priceGrosze, { currency: event.currency });
export const EVENT_ICON: Record<EventData['kind'], IconName> = {
  music: 'music', party: 'sparks', food: 'fork', art: 'image', market: 'shop', film: 'film', workshop: 'edit', other: 'calendar',
};

/** "Inne" says nothing: then it is simply an event. */
export const eventKind = (w: Glossary, event: Pick<EventData, 'kind'>): string => (event.kind === 'other' ? w.terms.event : w.eventKinds[event.kind]);

const DAY_MS = 86_400_000;
/** When it is, in one line: "Dziś, 18:00", "Teraz, do 21:00"; an exhibition ends on a day, not at an hour. */
export function eventWhen(f: Format, event: Pick<EventData, 'startsAt' | 'endsAt'>, now: number, words: { now: string; till(time: string): string }): { day: string; time: string } {
  if (!isOn(event, now)) return { day: capital(f.day(event.startsAt, { now })), time: f.time(event.startsAt) };
  if (!event.endsAt) return { day: words.now, time: f.time(event.startsAt) };
  const long = Date.parse(event.endsAt) - now > DAY_MS;
  return { day: words.now, time: words.till(long ? f.date(event.endsAt, 'short') : f.time(event.endsAt)) };
}

/** The date tile of an event: "sty", "5", "wt". */
export function dateTile(f: Format, startsAt: string): { month: string; day: string; weekday: string } {
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(f.locale, { ...options, timeZone: 'Europe/Warsaw' }).format(new Date(startsAt)).replace('.', '');
  return { month: part({ month: 'short' }), day: part({ day: 'numeric' }), weekday: part({ weekday: 'short' }) };
}

export function EventLine({ event, now, turn, onOpen }: { event: EventData; now: number; turn?: number; onOpen?(press: Press): void }) {
  const t = useT(copy);
  const o = useT(words);
  const f = useFormat();
  const w = glossary[useLocale()];
  const save = useSave('event', event);
  const title = f.pick(event.title);
  const { day, time } = eventWhen(f, event, now, { now: t('nowOn'), till: (at) => t('till', { time: at }) });
  const price = event.cancelled ? null : eventPrice(f, event, t('free').toLowerCase());
  const place = event.venue?.name ?? event.place.name;
  const away = event.distanceM === null ? null : f.distance(event.distanceM);
  return (
    <EventRow
      title={title} date={dateTile(f, event.startsAt)} tag={event.cancelled ? t('cancelled') : event.isNew ? `${o('fresh')} · ${eventKind(w, event)}` : eventKind(w, event)} time={`${day}, ${time}`}
      place={away ? `${place} · ${away}` : place} price={price} quiet={event.cancelled} morph={`event-${event.id}`} turn={turn}
      label={[title, `${day} ${time}`, place, price, event.cancelled ? t('cancelled') : null].filter(Boolean).join(', ')} onPress={onOpen ?? openEvent(event)}
      saved={event.saved} onSave={save.toggle} saveLabel={t(event.saved ? 'unsaveNamed' : 'saveNamed', { name: title })}
    />
  );
}

/** An event of today on the line "Dziś w mieście". */
export function EventTile({ event, now, turn }: { event: EventData; now: number; turn?: number }) {
  const t = useT(copy);
  const f = useFormat();
  const title = f.pick(event.title);
  const on = isOn(event, now);
  const { day, time } = eventWhen(f, event, now, { now: t('nowOn'), till: (at) => t('till', { time: at }) });
  const place = event.venue?.name ?? event.place.name;
  const price = eventPrice(f, event, t('free').toLowerCase());
  return (
    <EventCard
      id={event.venue?.id ?? event.id} title={title} photo={event.cover ?? event.venue?.cover ?? null} icon={EVENT_ICON[event.kind]} tag={day} live={on} time={time}
      place={price ? `${place} · ${price}` : place} label={`${title}, ${day} ${time}, ${place}`} morph={`event-${event.id}`} turn={turn} onPress={openEvent(event)}
    />
  );
}

/** A story of a place on the same line. */
export function StoryTile({ ring, seen, turn }: { ring: StoryRing; seen: boolean; turn?: number }) {
  const t = useT(copy);
  const f = useFormat();
  const newest = [...ring.stories].reverse();
  const story = newest.find((one) => one.photo) ?? newest[0];
  const text = story ? f.pick(story.text) : '';
  return (
    <EventCard
      id={ring.venue.id} title={ring.venue.name} photo={story?.photo ?? ring.venue.cover} icon={KIND_ICON[ring.venue.kind]} tag={t('story')} live={!seen}
      {...(story && { time: f.time(story.publishedAt) })} place={text} label={t('storyOf', { name: ring.venue.name })} morph={`story-${ring.venue.id}`} turn={turn}
      onPress={(press) => router.push('guest.stories', { venueId: ring.venue.id }, press)}
    />
  );
}
