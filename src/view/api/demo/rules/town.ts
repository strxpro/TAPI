/** What the city says to a person by itself: news of followed venues, something new to their taste, a saved event tomorrow. */
import type { AppLink, Id, Iso, L10n, Locale, NotificationKind, TownRef, VenueNews } from '../../contract';
import { DISCOVER, FOLLOW, INTERESTS, LIMITS, RECOMMEND, VENUE_KINDS } from '../../../config/business';
import { plain, type Ctx } from '../context';
import type { EventRow, NewsSentRow, PersonRow, RecommendationRow, VenueRow, WishRow } from '../schema';
import { DAY, HOUR, MINUTE, dateOf, instant, iso, ms, toLocal } from '../time';
import { inTown, townHere } from '../towns';
import { notify, shortDate, shortTime } from './notify';
import { memberOf } from './people';
import { eventEnd, eventTown, isListed, isPublic, isVisibleEvent, liveStories, offerStatus, publicVenues, remindAt, zoneOf } from './venues';

/** Nobody is woken up by a new cake. Personal messages do not ask about it. */
export function isQuietHour(ctx: Ctx): boolean {
  const { time } = toLocal(ctx.now);
  return time >= LIMITS.quietFrom || time < LIMITS.quietTo;
}

/* ─── news ─── */

export interface NewsItem {
  kind: VenueNews['kind'];
  id: Id;
  title: L10n;
  at: Iso;
  event: EventRow | null;
}

/** Everything true a venue has to say now: offers that work, events to come, stories still there. Newest first. */
export function newsOf(ctx: Ctx, venue: VenueRow): NewsItem[] {
  const items: NewsItem[] = [];
  for (const offer of ctx.db.by('offers', 'venueId', venue.id)) {
    if (offer.removedAt !== null || offerStatus(ctx, offer) !== 'live') continue;
    const published = offer.publishedAt ?? offer.createdAt;
    items.push({ kind: 'offer', id: offer.id, title: offer.title, at: offer.validFrom !== null && offer.validFrom > published ? offer.validFrom : published, event: null });
  }
  for (const event of ctx.db.by('events', 'venueId', venue.id)) {
    if (event.cancelled || eventEnd(event) <= ctx.now || !isVisibleEvent(ctx, event)) continue;
    items.push({ kind: 'event', id: event.id, title: event.title, at: event.createdAt, event });
  }
  for (const story of liveStories(ctx, venue)) items.push({ kind: 'story', id: story.id, title: story.text, at: story.publishedAt, event: null });
  return items.sort((a, b) => (a.at === b.at ? (a.id < b.id ? 1 : -1) : a.at < b.at ? 1 : -1));
}

/** Tell first about what one can still plan for. */
const WEIGHT: Record<VenueNews['kind'], number> = { event: 0, offer: 1, story: 2 };

const words = (text: L10n, locale: Locale): string => text[locale] || text.pl;
const eventVars = (ctx: Ctx, event: EventRow, venue: VenueRow | undefined) => (locale: Locale) => ({
  event: words(event.title, locale), place: event.place?.name ?? venue?.name ?? '', venue: venue?.name ?? '',
  date: shortDate(ms(event.startsAt), locale, zoneOf(ctx, event), ctx.now), time: shortTime(ms(event.startsAt), zoneOf(ctx, event)),
});

const sentTo = (ctx: Ctx, personId: Id, topic: NewsSentRow['topic'], withinMs: number): NewsSentRow[] =>
  ctx.db.by('newsSent', 'personId', personId).filter((row) => row.topic === topic && row.at > iso(ctx.now - withinMs));

function announce(ctx: Ctx, person: PersonRow, topic: NewsSentRow['topic'], thingId: Id, venueId: Id | null, message: { kind: NotificationKind; link: AppLink; vars: (locale: Locale) => Record<string, string> }): void {
  ctx.db.put('newsSent', { id: `${person.id}:${thingId}`, personId: person.id, topic, venueId, at: ctx.at });
  notify(ctx, { to: person.id, ...message });
}

/** People who can hear from us at all. */
const listeners = (ctx: Ctx): PersonRow[] => ctx.db.all('people').filter((person) => !person.demo && person.blocked === null && person.deletion === null);

/** News of venues with the bell on: one at most from a venue in a day, a few together, never at night. */
export function tellFollowers(ctx: Ctx): void {
  if (isQuietHour(ctx)) return;
  const before = iso(ctx.now - FOLLOW.settleMinutes * MINUTE);
  const after = iso(ctx.now - FOLLOW.newsHours * HOUR);
  for (const person of listeners(ctx)) {
    const bells = ctx.db.by('follows', 'personId', person.id).filter(({ notifyAt }) => notifyAt !== null);
    if (!bells.length) continue;
    let left = FOLLOW.perDay - sentTo(ctx, person.id, 'follows', DAY).length;
    const heard = new Set(sentTo(ctx, person.id, 'follows', FOLLOW.perVenueHours * HOUR).map(({ venueId }) => venueId));
    const news = bells.flatMap(({ venueId, notifyAt }) => {
      const venue = ctx.db.get('venues', venueId);
      if (!venue || !isPublic(venue) || heard.has(venueId) || memberOf(ctx, venueId, person.id)) return [];
      const best = newsOf(ctx, venue)
        .filter((item) => item.at > after && item.at <= before && item.at > (notifyAt ?? '9') && !ctx.db.get('newsSent', `${person.id}:${item.id}`))
        .sort((a, b) => WEIGHT[a.kind] - WEIGHT[b.kind])[0];
      return best ? [{ venue, item: best }] : [];
    }).sort((a, b) => WEIGHT[a.item.kind] - WEIGHT[b.item.kind] || (a.item.at === b.item.at ? (a.item.id < b.item.id ? -1 : 1) : a.item.at < b.item.at ? -1 : 1));
    for (const { venue, item } of news) {
      if (left-- <= 0) break;
      announce(ctx, person, 'follows', item.id, venue.id, item.event
        ? { kind: 'follow_event', link: { to: 'event', eventId: item.id }, vars: eventVars(ctx, item.event, venue) }
        : { kind: item.kind === 'offer' ? 'follow_offer' : 'follow_story', link: { to: 'venue', venueId: venue.id }, vars: (locale) => ({ venue: venue.name, offer: words(item.title, locale), text: words(item.title, locale) }) });
    }
  }
}

/** A new place or event to the taste of the person. Only after a yes, one a day. */
export function tellCurious(ctx: Ctx): void {
  if (isQuietHour(ctx)) return;
  const before = iso(ctx.now - DISCOVER.settleMinutes * MINUTE);
  for (const person of listeners(ctx)) {
    if (person.notify.discover !== true || !person.interests.length) continue;
    if (sentTo(ctx, person.id, 'discover', DAY).length >= DISCOVER.perDay || sentTo(ctx, person.id, 'discover', 7 * DAY).length >= DISCOVER.perWeek) continue;
    const knows = (id: Id): boolean => ctx.db.get('newsSent', `${person.id}:${id}`) !== undefined;
    const kinds = new Set(person.interests.flatMap((id) => INTERESTS[id].kinds));
    const events = new Set(person.interests.flatMap((id) => INTERESTS[id].events));
    const been = new Set(ctx.db.by('taps', 'personId', person.id).map(({ venueId }) => venueId));
    const venue = publicVenues(ctx, person.town).filter((one) => !isListed(one))
      .filter((one) => one.publicSince !== null && one.publicSince > iso(ctx.now - DISCOVER.venueHours * HOUR) && one.publicSince <= before)
      .filter((one) => kinds.has(one.kind) && !been.has(one.id) && !knows(one.id) && !memberOf(ctx, one.id, person.id) && !ctx.db.get('follows', `${person.id}:${one.id}`))
      .sort((a, b) => (a.publicSince === b.publicSince ? (a.id < b.id ? -1 : 1) : (a.publicSince ?? '') < (b.publicSince ?? '') ? -1 : 1))[0];
    if (venue) {
      announce(ctx, person, 'discover', venue.id, venue.id, {
        kind: 'discover_venue', link: { to: 'venue', venueId: venue.id }, vars: (locale) => ({ venue: venue.name, kind: VENUE_KINDS[venue.kind][locale], place: venue.district ?? venue.address }),
      });
      continue;
    }
    const event = ctx.db.all('events')
      .filter((one) => inTown({ town: eventTown(ctx, one) }, person.town) && events.has(one.kind) && !one.cancelled && one.createdAt > iso(ctx.now - DISCOVER.eventHours * HOUR) && one.createdAt <= before)
      .filter((one) => one.startsAt > ctx.at && one.startsAt < iso(ctx.now + DISCOVER.eventDaysAhead * DAY) && !knows(one.id) && isVisibleEvent(ctx, one))
      .filter((one) => !ctx.db.get('saves', `${person.id}:event:${one.id}`) && (one.venueId === null || !memberOf(ctx, one.venueId, person.id)))
      .sort((a, b) => (a.startsAt === b.startsAt ? (a.id < b.id ? -1 : 1) : a.startsAt < b.startsAt ? -1 : 1))[0];
    if (event) {
      const host = event.venueId === null ? undefined : ctx.db.get('venues', event.venueId);
      announce(ctx, person, 'discover', event.id, event.venueId, { kind: 'discover_event', link: { to: 'event', eventId: event.id }, vars: eventVars(ctx, event, host) });
    }
  }
}

/** „Daj znać, gdy tu będziecie”. A town without its own id in the wish is known by its name, in any of our languages. */
export const isWishFor = ({ kind, value, town: id }: Pick<WishRow, 'kind' | 'value' | 'town'>, town: TownRef): boolean =>
  kind === 'city' && (id ? id === town.id : Object.values(town.name).some((name) => name !== '' && plain(name) === plain(value)));

/** The first venue of a town somebody has asked for. Once: then the wish is done. */
export function tellTowns(ctx: Ctx): void {
  if (isQuietHour(ctx)) return;
  const asked = ctx.db.all('wishes').filter(({ kind }) => kind === 'city');
  if (!asked.length) return;
  // A place from our list is not TAPI in a town yet.
  const first = publicVenues(ctx).filter((venue) => !isListed(venue)).sort((a, b) => (a.publicSince ?? '').localeCompare(b.publicSince ?? '') || (a.id < b.id ? -1 : 1));
  for (const wish of asked) {
    const venue = first.find((one) => isWishFor(wish, townHere(one)));
    if (!venue || !listeners(ctx).some(({ id }) => id === wish.personId)) continue;
    const { name } = townHere(venue);
    ctx.db.remove('wishes', wish.id);
    notify(ctx, { to: wish.personId, kind: 'town_open', link: { to: 'venue', venueId: venue.id }, vars: (locale) => ({ town: name[locale] || name.pl, venue: venue.name }) });
  }
}

/** „Jutro”: once for every saved event, and once more when its hour changed. Too late for the day before = nothing. */
export function remindEvents(ctx: Ctx): void {
  for (const save of ctx.db.by('saves', 'type', 'event')) {
    const event = ctx.db.get('events', save.thingId);
    if (!event || save.remind === false || save.remindedFor === event.startsAt || event.cancelled || !isVisibleEvent(ctx, event)) continue;
    const zone = zoneOf(ctx, event);
    const due = remindAt(event.startsAt, zone);
    const midnight = instant(dateOf(ms(event.startsAt), zone), '00:00', zone);
    if (ctx.now < due || ctx.now >= midnight || ms(save.at) >= due || !ctx.db.get('people', save.personId)) continue;
    ctx.db.patch('saves', save.id, { remindedFor: event.startsAt });
    const host = event.venueId === null ? undefined : ctx.db.get('venues', event.venueId);
    notify(ctx, { to: save.personId, kind: 'event_reminder', link: { to: 'event', eventId: event.id }, vars: eventVars(ctx, event, host) });
  }
}

/** Longer than any limit looks back it is nobody's business what we have told whom. */
export function forgetNews(ctx: Ctx): void {
  const before = iso(ctx.now - 8 * DAY);
  for (const row of ctx.db.all('newsSent')) if (row.at < before) ctx.db.remove('newsSent', row.id);
}

/* ─── venues that recommend each other ─── */

export const recommendationOf = (ctx: Ctx, venueId: Id, otherId: Id): RecommendationRow | undefined => ctx.db.get('recommendations', `${venueId}:${otherId}`);
/** In the order the venue has put them. */
export const recommendedBy = (ctx: Ctx, venueId: Id): RecommendationRow[] =>
  ctx.db.by('recommendations', 'venueId', venueId).filter(({ on }) => on).sort((a, b) => a.place - b.place || (a.otherId < b.otherId ? -1 : 1));
/** Both do, and neither minds. */
export const isMutual = (ctx: Ctx, row: RecommendationRow): boolean => {
  const back = recommendationOf(ctx, row.otherId, row.venueId);
  return row.on && !row.refused && back !== undefined && back.on && !back.refused;
};
/** A team hears from one venue of at most so many new ones in a day, whatever is switched on and off. */
export const toldLately = (ctx: Ctx, venueId: Id): number =>
  ctx.db.by('recommendations', 'venueId', venueId).filter(({ toldAt }) => toldAt !== null && toldAt > iso(ctx.now - DAY)).length;
export const mayTell = (ctx: Ctx, venueId: Id): boolean => toldLately(ctx, venueId) < RECOMMEND.max;

