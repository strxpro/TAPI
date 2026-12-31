/** What is known about an hour that has not come yet. Pure, so that the numbers of the pin can be checked. */
import type { EventCard, Iso, Offer, VenueCard, Weekday } from '../../api/contract';

/** A place that opens later says when, but not until when. For so long after opening it is safe to count it. */
const SAFE_MS = 2 * 3_600_000;
/** An event without an end is taken to last this long. */
const LONG_MS = 3 * 3_600_000;

/** `null`: nobody knows. */
export function openAt({ open }: Pick<VenueCard, 'open'>, at: number, now: number): boolean | null {
  if (open.why === 'no_hours' || open.why === 'holiday') return null;
  if (open.why === 'eve') return false;
  if (Math.abs(at - now) < 60_000) return open.open;
  if (open.open) return !open.closesAt || at < Date.parse(open.closesAt);
  if (!open.opensAt || at < Date.parse(open.opensAt)) return false;
  return at < Date.parse(open.opensAt) + SAFE_MS || null;
}

export interface Till { venue: VenueCard; at: string }
/** Two facts for a town where nobody has a reward or an event: who is open the longest, and who shuts first (or, when nobody does, opens next). */
export function edgesAt(venues: readonly VenueCard[], at: number, now: number): { last: Till | null; next: (Till & { opens: boolean }) | null } {
  const till = venues.flatMap((venue) => (openAt(venue, at, now) === true && venue.open.open && venue.open.closesAt ? [{ venue, at: venue.open.closesAt }] : [])).sort((a, b) => (a.at < b.at ? -1 : 1));
  const from = venues.flatMap((venue) => (!venue.open.open && venue.open.opensAt && Date.parse(venue.open.opensAt) > at ? [{ venue, at: venue.open.opensAt }] : [])).sort((a, b) => (a.at < b.at ? -1 : 1));
  const last = till.at(-1) ?? null;
  const first = till[0];
  return { last, next: first && last && first.at < last.at ? { ...first, opens: false } : from[0] ? { ...from[0], opens: true } : null };
}

export interface Count { sure: number; more: boolean }
export function countOpen(venues: readonly VenueCard[], at: number, now: number): Count {
  const all = venues.map((venue) => openAt(venue, at, now));
  return { sure: all.filter((one) => one === true).length, more: all.some((one, i) => one === null && !['no_hours', 'holiday'].includes(venues[i]!.open.why)) };
}

/** The day of the week as in the contract (1 = Monday) and „HH:mm” of the town. */
function hourIn(at: number, timeZone: string): { weekday: Weekday; time: string } {
  const day = new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short' }).format(at);
  const time = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at);
  return { weekday: (['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(day) + 1) as Weekday, time };
}
/** A reward that somebody could get at this hour: its place is open and its own hours allow it. */
export function rewardAt(offer: Offer, venues: ReadonlyMap<string, VenueCard>, at: number, now: number, zone: string): boolean {
  const venue = venues.get(offer.venue.id);
  if (!venue || openAt(venue, at, now) !== true || offer.left === 0) return false;
  if (offer.validTo && Date.parse(offer.validTo) <= at) return false;
  if (!offer.window) return true;
  const { days, from, to } = offer.window;
  const { weekday, time } = hourIn(at, zone);
  const over = to <= from;
  if (days.includes(weekday) && time >= from && (over || time < to)) return true;
  return over && time < to && days.includes((weekday === 1 ? 7 : weekday - 1) as Weekday);
}

export const endOf = (event: Pick<EventCard, 'startsAt' | 'endsAt'>): number => (event.endsAt ? Date.parse(event.endsAt) : Date.parse(event.startsAt) + LONG_MS);
/** The first one that has not ended yet at this hour. */
export const nextAt = (events: readonly EventCard[], at: number): EventCard | null =>
  events.filter((event) => endOf(event) > at).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0] ?? null;

export const isoOf = (at: number): Iso => new Date(at).toISOString();
