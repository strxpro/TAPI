/** What stands in the carousel of the first screen: what goes on today, then the places of the town. */
import type { EventCard, LatLng, VenueCard } from '../../api/contract';
import { dateKey } from '../../i18n/core';
import type { Barwa } from '../../theme';
import type { City } from './data';
import { dyeOf } from './known';

export type Slide = { id: string; at: LatLng; hue: Barwa } & ({ venue: VenueCard; event: null } | { venue: null; event: EventCard });

/** More of them would hide the places, and the calendar is one touch away. */
const EVENTS = 5;

/** Of today; when nothing goes on today, the nearest one. `events` come soonest first. */
export function firstEvents(events: readonly EventCard[], today: string, zone: string): readonly EventCard[] {
  const now = events.filter((event) => dateKey(event.startsAt, event.timezone ?? zone) <= today);
  return (now.length ? now : events.slice(0, 1)).slice(0, EVENTS);
}

/** The first screen praises, so a place that lives from alcohol is not in it. The list, the map and the search have it. */
export function leadOf({ venues, events, today, town }: City): readonly Slide[] {
  const praised = venues.filter(({ alcohol }) => !alcohol);
  const shown = praised.length ? praised : venues;
  // An open place shown in a photograph of itself goes before those with a picture that only gives the mood.
  const own = shown.filter(({ cover, open, sample }) => cover && open.open && !sample && cover.source?.kind !== 'mood');
  const dry = new Set(venues.filter(({ alcohol }) => alcohol).map(({ id }) => id));
  const coming = events.filter(({ venue }) => !venue || !dry.has(venue.id));
  return [
    ...firstEvents(coming, today, town.timezone).map((event): Slide => ({ id: `event-${event.id}`, at: event.place, hue: dyeOf(event.id), event, venue: null })),
    ...[...own, ...shown.filter((one) => !own.includes(one))].map((venue): Slide => ({ id: `venue-${venue.id}`, at: venue, hue: venue, venue, event: null })),
  ];
}
