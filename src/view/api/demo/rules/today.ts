/** „Dziś dla Ciebie”: which cards the day has. The same rule stands in the database, in `private.today_cards`. */
import type { Id, InterestId, LatLng, Person, TodayCard, TownRef } from '../../contract';
import { INTERESTS } from '../../../config/business';
import { uniq, type Ctx } from '../context';
import type { EventRow, VenueRow } from '../schema';
import { addDays, dateOf, instant, iso } from '../time';
import { inTown } from '../towns';
import { bookingSlots } from './bookings';
import { eitherBlocks, friendsOf } from './friends';
import { openState } from './hours';
import { eventCard, eventEnd, eventTown, goingTo, isFresh, isPublic, isReachable, isVisibleEvent, publicVenues, ratingOf, takesBookings, venueCard } from './venues';

/** Cards of a day, and for whom a table is looked up, from when it counts as the evening. */
const MOST = 5;
/** A quiet town has at least so many, as long as it has good addresses of different kinds. */
const LEAST = 3;
const PARTY = 2;
const EVENING = '18:00';
/** How far ahead an event still is news of today, days. */
const AHEAD = 14;
/** Guests rate it well: from so many stars, by at least so many people. */
const WELL = { average: 4.5, count: 3 } as const;

/** What a thing draws for the day: from its id and the date, so it is the same for everybody and nobody can buy a better one. */
export function lotOf(text: string): number {
  let lot = 2_166_136_261;
  for (const char of text) lot = Math.imul(lot ^ char.charCodeAt(0), 16_777_619);
  lot = Math.imul(lot ^ (lot >>> 15), 2_246_822_519);
  lot = Math.imul(lot ^ (lot >>> 13), 3_266_489_917);
  return (lot ^ (lot >>> 16)) >>> 0;
}

/** A friend said where they are: the latest first, `venueId` only of a public place of this town. */
export interface Seen { person: Person; venueId: Id }

export function todayCards(ctx: Ctx, town: TownRef | null, zone: string | undefined, here: readonly Seen[], near?: LatLng): { date: string; cards: TodayCard[] } {
  const date = dateOf(ctx.now, zone);
  const draw = <T extends { id: Id }>(rows: readonly T[], first: (row: T) => number = () => 0): T[] =>
    rows.map((row) => ({ row, first: first(row), lot: lotOf(`${date}:${row.id}`) })).sort((a, b) => b.first - a.first || a.lot - b.lot).map(({ row }) => row);
  const used = new Set<Id>();
  const take = (venue: VenueRow) => {
    used.add(venue.id);
    return venueCard(ctx, venue, near);
  };
  // Alcohol is never put in front of anybody by itself.
  const places = publicVenues(ctx, town).filter(({ alcohol }) => !alcohol);
  const left = (): VenueRow[] => places.filter(({ id }) => !used.has(id));
  const coming = ctx.db.all('events')
    .filter((event) => eventEnd(event) > ctx.now && !event.cancelled && isVisibleEvent(ctx, event) && inTown({ town: eventTown(ctx, event) }, town) && event.startsAt < iso(instant(addDays(date, AHEAD + 1), '00:00', zone)))
    .sort((a, b) => (a.startsAt === b.startsAt ? (a.id < b.id ? -1 : 1) : a.startsAt < b.startsAt ? -1 : 1));
  const cards: TodayCard[] = [];

  const friend = friends();
  if (friend) cards.push(friend);
  for (const venue of draw(left().filter((one) => takesBookings(ctx, one)))) {
    const day = dateOf(ctx.now, venue.timezone);
    const free = PARTY > venue.booking.maxParty ? [] : bookingSlots(ctx, venue, day, PARTY).filter(({ state }) => state !== 'full');
    const slot = free.find(({ time }) => time >= EVENING) ?? free[0];
    if (!slot) continue;
    cards.push({ why: 'table', venue: take(venue), date: day, time: slot.time, party: PARTY });
    break;
  }
  const event = draw(later()).at(0);
  if (event) {
    if (event.venueId !== null) used.add(event.venueId);
    cards.push({ why: 'event', event: eventCard(ctx, event, near) });
  }
  const fresh = draw(left().filter((venue) => isFresh(ctx, venue))).at(0);
  if (fresh) cards.push({ why: 'new', venue: take(fresh) });
  const address = draw(left().filter(isReachable), (venue) => Number(openState(venue, ctx.now).open)).at(0);
  if (address) cards.push({ why: 'address', venue: take(address) });
  if (cards.length < MOST) {
    const liked = draw(left().filter((venue) => likedBy(venue) !== undefined), (venue) => Number(likedBy(venue) !== null)).at(0);
    if (liked) cards.push({ why: 'liked', interest: likedBy(liked) ?? null, venue: take(liked) });
  }
  while (cards.length < LEAST) {
    const kinds = new Set([...used].map((id) => ctx.db.get('venues', id)?.kind));
    const other = draw(left().filter((venue) => isReachable(venue) && !kinds.has(venue.kind)), (venue) => Number(openState(venue, ctx.now).open)).at(0);
    if (!other) break;
    cards.push({ why: 'address', venue: take(other) });
  }
  return { date, cards: cards.sort((a, b) => lotOf(`${date}:${a.why}`) - lotOf(`${date}:${b.why}`)) };

  /** Where a friend is now, or the nearest event one of them is going to. */
  function friends(): TodayCard | null {
    const first = here.find(({ venueId }) => shown(venueId));
    const venue = first && shown(first.venueId);
    if (first && venue) {
      const others = uniq(here.filter(({ venueId }) => venueId === venue.id).map(({ person }) => person.id)).length - 1;
      return { why: 'friends', person: first.person, others, venue: take(venue), event: null };
    }
    const { me } = ctx;
    const mine = new Set(me ? friendsOf(ctx, me.id).filter(({ id }) => !eitherBlocks(ctx, me.id, id)).map(({ id }) => id) : []);
    for (const row of mine.size ? coming : []) {
      const card = eventCard(ctx, row, near);
      const [person] = card.friendsGoing ?? [];
      if (!person) continue;
      used.add(row.id);
      if (row.venueId !== null) used.add(row.venueId);
      return { why: 'friends', person, others: goingTo(ctx, row.id).filter(({ personId }) => mine.has(personId)).length - 1, venue: null, event: card };
    }
    return null;
  }
  function shown(venueId: Id): VenueRow | undefined {
    const venue = ctx.db.get('venues', venueId);
    return venue && isPublic(venue) ? venue : undefined;
  }
  /** Today's events, or the nearest one when there are none, already stand at the top of the screen. */
  function later(): EventRow[] {
    const tomorrow = iso(instant(addDays(date, 1), '00:00', zone));
    const rest = coming.filter(({ startsAt }) => startsAt >= tomorrow);
    return (rest.length < coming.length ? rest : rest.slice(1)).filter(({ id, venueId }) => !used.has(id) && !(venueId !== null && used.has(venueId)));
  }
  /** Why I may like it. `null` = guests rate it well, `undefined` = nothing to say. */
  function likedBy(venue: VenueRow): InterestId | null | undefined {
    const interest = ctx.me?.interests.toSorted().find((id) => INTERESTS[id].kinds.includes(venue.kind));
    if (interest) return interest;
    const rating = ratingOf(ctx, venue.id);
    return rating && rating.average >= WELL.average && rating.count >= WELL.count ? null : undefined;
  }
}
