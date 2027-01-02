/** A venue as the guest, its team and lists see it. */
import type {
  BizVenue, BizVenueRef, ContactCard, EventCard, EventDetail, Id, Iso, LatLng, Offer, OfferStatus, PlanId, PlanLimits, Review, Story, VenueCard, VenueContact,
  StoryRing, TownRef, VenueDetail, VenueRef, VenueRole,
} from '../../contract';
import { currencyIn } from '../../towns/first';
import { BOOKING, COUNTRIES, COUPON, FRESH, PLANS, POPULAR, REMIND, TAP } from '../../../config/business';
import type { ClaimRow, EventRow, FollowRow, OfferRow, ReviewRow, StoryRow, VenueRow } from '../schema';
import { localeOf, newest, strangerName, type Ctx } from '../context';
import { inTown, townHere } from '../towns';
import { DAY, HOUR, addDays, dateOf, instant, iso, ms, toLocal, workDayOf } from '../time';
import { audienceBlock, audienceOf, claimUntil, keepOf, usableBetween, visitsOf, windowOn } from './audience';
import { openAround, openSpans, openState, weekAhead, windowSpans, hasHours } from './hours';
import { areFriends, eitherBlocks } from './friends';
import { balanceOf, flagOn, memberOf, personView, roleIn } from './people';

export function distanceM(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return Math.round(2 * 6_371_000 * Math.asin(Math.sqrt(h)));
}

/* ─── who sees it ─── */

export const isPublic = (venue: VenueRow): boolean => venue.status === 'verified' && !venue.hidden && venue.removedAt === null;
/** The team and the admin see a venue before the others do. */
export const maySee = (ctx: Ctx, venue: VenueRow): boolean =>
  venue.removedAt === null && (isPublic(venue) || ctx.me?.isAdmin === true || roleIn(ctx, venue.id) !== null);
/** Of one town, or all of them. */
export const publicVenues = (ctx: Ctx, town?: TownRef | null): VenueRow[] => ctx.db.all('venues').filter((venue) => isPublic(venue) && inTown(venue, town));

/* ─── new, liked, followed ─── */

export const isFresh = (ctx: Ctx, venue: VenueRow): boolean => !venue.listing && venue.publicSince !== null && ms(venue.publicSince) > ctx.now - FRESH.venueDays * DAY;
/** Different guests lately, the team trying its own stand left out. */
export function guestsLately(ctx: Ctx, venueId: Id): number {
  const since = iso(ctx.now - POPULAR.days * DAY);
  return new Set(ctx.db.by('taps', 'venueId', venueId).flatMap((tap) => (tap.test || tap.at <= since || tap.personId === null ? [] : [tap.personId]))).size;
}
export const isPopular = (ctx: Ctx, venueId: Id): boolean => guestsLately(ctx, venueId) >= POPULAR.minGuests;
export const followOf = (ctx: Ctx, venueId: Id): FollowRow | undefined => (ctx.me ? ctx.db.get('follows', `${ctx.me.id}:${venueId}`) : undefined);

/* ─── plan ─── */

export const planOf = (ctx: Ctx, venue: VenueRow): PlanId => {
  if (venue.plan === 'base' || (venue.planUntil !== null && venue.planUntil <= ctx.at)) return 'base';
  return venue.plan === 'vip' && !flagOn(ctx, 'vip') ? 'pro' : venue.plan;
};
export const limitsOf = (ctx: Ctx, venue: VenueRow): PlanLimits => PLANS[planOf(ctx, venue)];
export const takesBookings = (ctx: Ctx, venue: VenueRow): boolean =>
  isPublic(venue) && venue.booking.enabled && limitsOf(ctx, venue).bookings && flagOn(ctx, 'bookings') && hasHours({ week: venue.booking.hours ?? venue.week, exceptions: venue.exceptions });

/** The hours in which tables can be booked. Days that are different stay different here too. */
export const bookingHours = (venue: VenueRow) => ({ ...venue, week: venue.booking.hours ?? venue.week });

/* ─── offers ─── */

export function claimsOf(ctx: Ctx, offerId: Id): { taken: number; used: number; claimed: number } {
  const claims = ctx.db.by('claims', 'offerId', offerId);
  const used = claims.filter(({ status }) => status === 'used').length;
  return { used, taken: used + claims.filter(({ status }) => status === 'active').length, claimed: claims.length };
}
export const leftOf = (ctx: Ctx, offer: OfferRow): number | null =>
  offer.stock === null ? null : Math.max(0, offer.stock - claimsOf(ctx, offer.id).taken);

const isOver = (ctx: Ctx, offer: OfferRow): boolean => offer.validTo !== null && offer.validTo <= ctx.at;
/** Published, not stopped and not over: these take the places of the plan. */
export const holdsPlace = (ctx: Ctx, offer: OfferRow): boolean => offer.published && !offer.paused && offer.removedAt === null && !isOver(ctx, offer);

export function offerStatus(ctx: Ctx, offer: OfferRow): OfferStatus {
  if (!offer.published) return 'draft';
  if (isOver(ctx, offer)) return 'ended';
  if (offer.paused) return 'paused';
  const venue = ctx.db.get('venues', offer.venueId);
  if (venue) {
    // A smaller plan pauses the older offers by itself, a bigger one wakes them up.
    const places = ctx.db.by('offers', 'venueId', venue.id).filter((row) => holdsPlace(ctx, row)).sort(newest((row) => row.createdAt));
    if (places.findIndex((row) => row.id === offer.id) >= limitsOf(ctx, venue).activeOffers) return 'paused';
  }
  if (offer.validFrom !== null && offer.validFrom > ctx.at) return 'scheduled';
  return leftOf(ctx, offer) === 0 ? 'sold_out' : 'live';
}

/** What guests see: also sold out offers, so that a coupon that comes back brings the offer back. */
export function visibleOffers(ctx: Ctx, venue: VenueRow): OfferRow[] {
  return ctx.db.by('offers', 'venueId', venue.id)
    .filter((offer) => offer.removedAt === null && ['live', 'sold_out'].includes(offerStatus(ctx, offer)))
    .sort((a, b) => a.cost - b.cost || newest<OfferRow>((row) => row.createdAt)(a, b));
}

/** On the city's shelf and not sold out. Hours and my own points do not matter here. */
export function isLiveOffer(ctx: Ctx, offer: OfferRow): boolean {
  const venue = ctx.db.get('venues', offer.venueId);
  return venue !== undefined && isPublic(venue) && offer.removedAt === null && offerStatus(ctx, offer) === 'live';
}

/** Is there still a moment today in which the offer can be used? */
function usableToday(ctx: Ctx, venue: VenueRow, offer: OfferRow): boolean {
  if (offerStatus(ctx, offer) !== 'live') return false;
  const endOfDay = instant(addDays(workDayOf(ctx.now, venue.timezone), 1), '05:00', venue.timezone);
  const windows = offer.window ? windowSpans(offer.window, ctx.now, venue.timezone, 3) : [{ start: ctx.now, end: endOfDay }];
  const open = hasHours(venue) ? openSpans(venue, addDays(dateOf(ctx.now, venue.timezone), -1), 3) : [{ start: ctx.now, end: endOfDay }];
  return windows.some((w) => open.some((o) => {
    const start = Math.max(w.start, o.start, ctx.now);
    return start < endOfDay && start < Math.min(w.end, o.end);
  }));
}
export const firstOffer = (ctx: Ctx, venue: VenueRow): OfferRow | null => visibleOffers(ctx, venue).find((offer) => usableToday(ctx, venue, offer)) ?? null;

export type ClaimBlock = NonNullable<Offer['my']['why']>;

export const activeClaims = (ctx: Ctx, personId: Id): ClaimRow[] => ctx.db.by('claims', 'personId', personId).filter(({ status }) => status === 'active');
/** Only a short coupon keeps the guest from taking another short one. */
export const shortClaim = (claims: readonly ClaimRow[]): ClaimRow | undefined => claims.find((claim) => keepOf(claim) === 'short');
export const CLAIMS_WINDOW = 24 * HOUR;
export const TAP_WINDOW = TAP.againAfterHours * HOUR;

/** The one rule behind the button „przytrzymaj, żeby odebrać” and behind `coupons.claim`. */
export function claimBlock(ctx: Ctx, venue: VenueRow, offer: OfferRow): ClaimBlock | null {
  const me = ctx.me;
  const mine = me ? ctx.db.by('claims', 'personId', me.id) : [];
  const active = mine.filter(({ status }) => status === 'active');
  if (active.some(({ offerId }) => offerId === offer.id)) return null;
  if (leftOf(ctx, offer) === 0) return 'sold_out';
  const short = keepOf(offer) === 'short';
  if (short) {
    if (hasHours(venue) && !openState(venue, ctx.now).open) return 'closed';
    if (offer.window && !windowOn(venue, offer.window, ctx.now)) return 'window';
  } else {
    // It may be taken at any hour, as long as there is still one in which it works.
    const until = claimUntil(venue, offer, ctx.now);
    if (!usableBetween(venue, null, ctx.now, until)) return 'closed';
    if (offer.window && !usableBetween(venue, offer.window, ctx.now, until)) return 'window';
  }
  if (!me) return 'sign_in';
  if (short && shortClaim(active)) return 'other_active';
  if (offer.perGuest !== null && mine.filter((claim) => claim.offerId === offer.id && claim.status === 'used').length >= offer.perGuest) return 'used';
  if (mine.filter((claim) => claim.createdAt > iso(ctx.now - CLAIMS_WINDOW)).length >= COUPON.perDay) return 'day_limit';
  return audienceBlock(ctx, venue, offer, me.id) ?? (balanceOf(ctx, me.id) < offer.cost ? 'points' : null);
}

export function offerView(ctx: Ctx, venue: VenueRow, offer: OfferRow): Offer {
  const why = claimBlock(ctx, venue, offer);
  return {
    id: offer.id,
    venue: venueRef(venue),
    title: offer.title,
    terms: offer.terms,
    reward: offer.reward,
    photo: offer.photo,
    cost: offer.cost,
    validTo: offer.validTo,
    window: offer.window,
    audience: audienceOf(offer),
    keep: keepOf(offer),
    left: leftOf(ctx, offer),
    my: { canClaim: why === null, why, visits: ctx.me ? visitsOf(ctx, venue.id, ctx.me.id) : 0 },
  };
}

/* ─── stories ─── */

export const isLiveStory = (ctx: Ctx, story: StoryRow): boolean => story.removedAt === null && story.publishedAt <= ctx.at && story.expiresAt > ctx.at;
/** Oldest first. */
export function liveStories(ctx: Ctx, venue: VenueRow): StoryRow[] {
  if (!flagOn(ctx, 'stories')) return [];
  return ctx.db.by('stories', 'venueId', venue.id)
    .filter((story) => isLiveStory(ctx, story))
    .sort(newest((story) => story.publishedAt))
    .slice(0, limitsOf(ctx, venue).liveStories)
    .reverse();
}
/** Is there anything on it to read? */
export const hasMenu = (ctx: Ctx, venueId: Id): boolean => (ctx.db.get('menus', venueId)?.sections ?? []).some(({ items }) => items.length > 0);
export const sawStory = (ctx: Ctx, storyId: Id): boolean => ctx.me !== null && ctx.db.get('storySeen', `${ctx.me.id}:${storyId}`) !== undefined;
export function storyView(ctx: Ctx, story: StoryRow): Story {
  const { action } = story;
  let works = false;
  if (action?.to === 'offer') {
    const offer = ctx.db.get('offers', action.id);
    works = offer !== undefined && offer.removedAt === null && offerStatus(ctx, offer) === 'live';
  } else if (action?.to === 'menu') {
    works = hasMenu(ctx, story.venueId);
  } else if (action) {
    const event = ctx.db.get('events', action.id);
    works = event !== undefined && !event.cancelled && isVisibleEvent(ctx, event);
  }
  return {
    id: story.id, photo: story.photo, ...(story.video && { video: story.video }), text: story.text, action: works ? action : null,
    publishedAt: story.publishedAt, expiresAt: story.expiresAt, seen: sawStory(ctx, story.id),
  };
}

/** Everything live from one venue, as whoever asks has seen it. */
export function storyRing(ctx: Ctx, venue: VenueRow): StoryRing {
  const stories = liveStories(ctx, venue).map((story) => storyView(ctx, story));
  return { venue: venueRef(venue), stories, allSeen: stories.every(({ seen }) => seen) };
}

/* ─── events ─── */

/** An event without an end is over four hours after it began. */
export const eventEnd = (event: EventRow): number => (event.endsAt ? ms(event.endsAt) : ms(event.startsAt) + 4 * HOUR);
/** Upcoming events of a venue that fit in its plan: the newest ones, the rest waits. Past and cancelled take no place. */
function fitsPlan(ctx: Ctx, venue: VenueRow, event: EventRow): boolean {
  const upcoming = ctx.db.by('events', 'venueId', venue.id)
    .filter((row) => row.removedAt === null && !row.cancelled && eventEnd(row) > ctx.now)
    .sort(newest((row) => row.createdAt));
  const place = upcoming.findIndex((row) => row.id === event.id);
  return place < limitsOf(ctx, venue).upcomingEvents;
}
/** Also past and cancelled ones: a link to them still opens. */
export function isVisibleEvent(ctx: Ctx, event: EventRow): boolean {
  if (event.removedAt !== null) return false;
  if (event.venueId === null) return true;
  const venue = ctx.db.get('venues', event.venueId);
  return venue !== undefined && isPublic(venue) && fitsPlan(ctx, venue, event);
}
/** The day before, 24 hours ahead when that is between the hours of `REMIND`, otherwise at the nearer of them. */
export function remindAt(startsAt: Iso, zone: string): number {
  const { date, time } = toLocal(ms(startsAt), zone);
  return instant(addDays(date, -1), time < REMIND.from ? REMIND.from : time > REMIND.to ? REMIND.to : time, zone);
}
/** Where the venue stands, or for an event of a city where its pin is. */
export const eventTown = (ctx: Ctx, event: EventRow): TownRef => townHere((event.venueId === null ? undefined : ctx.db.get('venues', event.venueId)) ?? event);
export const zoneOf = (ctx: Ctx, event: EventRow): string => (event.venueId === null ? undefined : ctx.db.get('venues', event.venueId))?.timezone ?? COUNTRIES[eventTown(ctx, event).country].timezone;
/** When the message about a saved event comes, `null` = it will not. */
export function remindOf(ctx: Ctx, event: EventRow): Iso | null {
  const save = ctx.me ? ctx.db.get('saves', `${ctx.me.id}:event:${event.id}`) : undefined;
  if (!save || save.remind === false || event.cancelled || save.remindedFor === event.startsAt) return null;
  const at = remindAt(event.startsAt, zoneOf(ctx, event));
  return at > ctx.now ? iso(at) : null;
}

/** Who said „Idę”, the first one first. */
export const goingTo = (ctx: Ctx, eventId: Id) =>
  ctx.db.by('saves', 'thingId', eventId).filter(({ type, goingAt }) => type === 'event' && goingAt !== undefined)
    .sort((a, b) => ((a.goingAt ?? '') === (b.goingAt ?? '') ? (a.personId < b.personId ? -1 : 1) : (a.goingAt ?? '') < (b.goingAt ?? '') ? -1 : 1));

export function eventCard(ctx: Ctx, event: EventRow, near?: LatLng): EventCard {
  const venue = event.venueId === null ? undefined : ctx.db.get('venues', event.venueId);
  const town = eventTown(ctx, event);
  const { me } = ctx;
  const going = goingTo(ctx, event.id);
  const place = event.place ?? { name: venue?.name ?? '', address: venue?.address ?? '', lat: venue?.lat ?? 0, lng: venue?.lng ?? 0 };
  return {
    id: event.id, title: event.title, kind: event.kind, startsAt: event.startsAt, endsAt: event.endsAt, priceGrosze: event.priceGrosze,
    venue: venue ? venueRef(venue) : null, place, distanceM: near ? distanceM(near, place) : null, cover: event.cover,
    cancelled: event.cancelled, saved: isSaved(ctx, 'event', event.id), district: venue?.district ?? null,
    isNew: ms(event.createdAt) > ctx.now - FRESH.eventHours * HOUR, remindAt: remindOf(ctx, event), town, timezone: zoneOf(ctx, event), currency: currencyIn(town),
    going: me !== null && going.some(({ personId }) => personId === me.id), goingCount: going.length,
    friendsGoing: me === null ? [] : going.filter(({ personId }) => areFriends(ctx, me.id, personId) && !eitherBlocks(ctx, me.id, personId)).slice(0, 3)
      .flatMap(({ personId }) => { const person = ctx.db.get('people', personId); return person ? [personView(person)] : []; }),
  };
}
export const eventDetail = (ctx: Ctx, event: EventRow, near?: LatLng): EventDetail => ({ ...eventCard(ctx, event, near), about: event.about, ticketUrl: event.ticketUrl });

/* ─── the card ─── */

export const isSaved = (ctx: Ctx, type: 'venue' | 'event', id: Id): boolean => ctx.me !== null && ctx.db.get('saves', `${ctx.me.id}:${type}:${id}`) !== undefined;

export const hueOf = (venue: VenueRow): number | null => venue.hue ?? venue.photos[0]?.hue ?? null;
/** From our list, or invented for the demo. A venue somebody made on this phone is neither. */
export const isListed = (venue: VenueRow): boolean => Boolean(venue.listing);
export const marksOf = (venue: VenueRow) => ({ listed: isListed(venue), sample: venue.demo === true && !isListed(venue) });
export const venueRef = (venue: VenueRow): VenueRef => ({
  id: venue.id, slug: venue.slug, name: venue.name, kind: venue.kind, cover: venue.photos[0] ?? null, hue: hueOf(venue), logo: venue.logo ?? null, currency: currencyIn(venue.town),
  ...marksOf(venue), kindName: venue.kindName ?? null,
});
export const refById = (ctx: Ctx, id: Id): VenueRef | null => {
  const venue = ctx.db.get('venues', id);
  return venue ? venueRef(venue) : null;
};
export const venueContact = (venue: VenueRow): VenueContact => ({ ...venueRef(venue), address: venue.address, lat: venue.lat, lng: venue.lng, phone: venue.phone });

/** An e-mail only when the owner said that guests may see it. */
const linksOf = ({ links }: VenueRow): VenueRow['links'] => ({ ...links, googleProfile: links.googleProfile ?? null });
const guestEmail = (venue: VenueRow): string | null => (venue.emailPublic ? (venue.email ?? null) : null);
/** Any way at all to reach it: without one there is nothing to put on a visiting card. */
export const isReachable = (venue: VenueRow): boolean => {
  const { website, instagram, facebook, googleProfile } = venue.links;
  return [venue.phone, guestEmail(venue), website, instagram, facebook, googleProfile].some(Boolean);
};
export const contactCard = (ctx: Ctx, venue: VenueRow, near?: LatLng): ContactCard => ({
  ...venueContact(venue), tagline: venue.tagline, district: venue.district, town: townHere(venue), open: openState(venue, ctx.now), distanceM: near ? Math.round(distanceM(near, venue)) : null,
  email: guestEmail(venue), links: linksOf(venue), saved: isSaved(ctx, 'venue', venue.id), updatedAt: venue.updatedAt ?? null, checkedOn: venue.listing?.checkedOn ?? null,
});

export function ratingOf(ctx: Ctx, venueId: Id): VenueCard['rating'] {
  if (!flagOn(ctx, 'reviews')) return null;
  const reviews = ctx.db.by('reviews', 'venueId', venueId);
  if (!reviews.length) return null;
  return { average: Math.round((reviews.reduce((sum, { stars }) => sum + stars, 0) / reviews.length) * 10) / 10, count: reviews.length };
}

export function venueCard(ctx: Ctx, venue: VenueRow, near?: LatLng): VenueCard {
  const offer = isPublic(venue) ? firstOffer(ctx, venue) : null;
  const stories = isPublic(venue) ? liveStories(ctx, venue) : [];
  return {
    ...venueRef(venue),
    tagline: venue.tagline,
    address: venue.address,
    district: venue.district,
    town: townHere(venue),
    lat: venue.lat,
    lng: venue.lng,
    priceLevel: venue.priceLevel,
    moods: venue.moods,
    open: openState(venue, ctx.now),
    rating: ratingOf(ctx, venue.id),
    distanceM: near ? distanceM(near, venue) : null,
    offer: offer ? { id: offer.id, title: offer.title, cost: offer.cost } : null,
    stories: !stories.length ? 'none' : stories.every((story) => sawStory(ctx, story.id)) ? 'seen' : 'new',
    takesBookings: takesBookings(ctx, venue),
    sponsored: limitsOf(ctx, venue).sponsored,
    saved: isSaved(ctx, 'venue', venue.id),
    visits: ctx.me ? ctx.db.by('taps', 'personId', ctx.me.id).filter((tap) => tap.venueId === venue.id).length : 0,
    traits: venue.traits ?? [],
    followed: followOf(ctx, venue.id) !== undefined,
    mine: ctx.me !== null && memberOf(ctx, venue.id, ctx.me.id) !== undefined,
    isNew: isFresh(ctx, venue),
    popular: isPopular(ctx, venue.id),
    alcohol: venue.alcohol === true,
  };
}

/** When may this person tap here again, `null` = now. */
export function nextTapAt(ctx: Ctx, venue: VenueRow): number | null {
  if (!ctx.me || memberOf(ctx, venue.id, ctx.me.id)) return null;
  const last = lastTap(ctx, venue.id);
  return last !== null && last + TAP_WINDOW > ctx.now ? last + TAP_WINDOW : null;
}
function lastTap(ctx: Ctx, venueId: Id): number | null {
  if (!ctx.me) return null;
  const times = ctx.db.by('taps', 'personId', ctx.me.id).filter((tap) => tap.venueId === venueId).map((tap) => ms(tap.at));
  return times.length ? Math.max(...times) : null;
}

export function reviewView(ctx: Ctx, review: ReviewRow): Review {
  return {
    id: review.id, stars: review.stars, text: review.text, author: strangerName(ctx.db.get('people', review.personId), localeOf(ctx)),
    visitedOn: review.visitedOn, at: review.at, mine: review.personId === ctx.me?.id, reply: review.reply,
  };
}

export function venueDetail(ctx: Ctx, venue: VenueRow, near?: LatLng): VenueDetail {
  const today = dateOf(ctx.now, venue.timezone);
  const last = lastTap(ctx, venue.id);
  const next = nextTapAt(ctx, venue);
  const mine = ctx.me ? ctx.db.by('reviews', 'venueId', venue.id).find((review) => review.personId === ctx.me?.id) : undefined;
  const working = ctx.me ? memberOf(ctx, venue.id, ctx.me.id) !== undefined : false;
  const follow = followOf(ctx, venue.id);
  const tapped = ctx.me ? ctx.db.by('taps', 'personId', ctx.me.id).some((tap) => tap.venueId === venue.id && !tap.test) : false;
  return {
    ...venueCard(ctx, venue, near),
    about: venue.about,
    phone: venue.phone,
    email: guestEmail(venue),
    links: linksOf(venue),
    photos: isListed(venue) ? venue.photos : venue.photos.slice(0, limitsOf(ctx, venue).photos),
    timezone: venue.timezone,
    week: weekAhead(venue, today),
    exceptions: venue.exceptions.filter(({ date }) => date >= today && date < addDays(today, 30)),
    offers: visibleOffers(ctx, venue).map((offer) => offerView(ctx, venue, offer)),
    events: ctx.db.by('events', 'venueId', venue.id)
      .filter((event) => !event.cancelled && eventEnd(event) > ctx.now && isVisibleEvent(ctx, event))
      .sort((a, b) => (a.startsAt < b.startsAt ? -1 : 1))
      .slice(0, 5)
      .map((event) => eventCard(ctx, event, near)),
    hasMenu: hasMenu(ctx, venue.id),
    booking: takesBookings(ctx, venue) ? { maxParty: venue.booking.maxParty, lastDate: addDays(today, BOOKING.daysAhead) } : null,
    preview: !isPublic(venue),
    my: {
      lastVisitAt: last === null ? null : iso(last),
      nextTapAt: next === null ? null : iso(next),
      canReview: tapped && !working && flagOn(ctx, 'reviews'),
      review: mine ? reviewView(ctx, mine) : null,
      followNotify: follow ? follow.notifyAt !== null : null,
    },
    updatedAt: venue.updatedAt ?? null,
    listing: listingOf(venue),
  };
}
/** The months and seasons stay here: a guest reads the sentence and the week that is on. */
function listingOf({ listing }: VenueRow): VenueDetail['listing'] {
  if (!listing) return null;
  const { months: _, seasons: __, ...shown } = listing as typeof listing & { seasons?: unknown };
  return shown;
}

/* ─── for the team ─── */

export const bizVenueRef = (ctx: Ctx, venue: VenueRow, role: VenueRole, access: BizVenueRef['access'] = 'active'): BizVenueRef => ({
  ...venueRef(venue), role, access, status: venue.status, plan: planOf(ctx, venue),
});

export function bizVenue(ctx: Ctx, venue: VenueRow, role: VenueRole): BizVenue {
  const working = workDayOf(ctx.now, venue.timezone);
  return {
    ...bizVenueRef(ctx, venue, role),
    tagline: venue.tagline,
    about: venue.about,
    address: venue.address,
    district: venue.district,
    town: townHere(venue),
    lat: venue.lat,
    lng: venue.lng,
    timezone: venue.timezone,
    phone: venue.phone,
    email: venue.email ?? null,
    emailPublic: venue.emailPublic === true,
    links: linksOf(venue),
    priceLevel: venue.priceLevel,
    moods: venue.moods,
    traits: venue.traits ?? [],
    followers: ctx.db.by('follows', 'venueId', venue.id).length,
    hueChosen: typeof venue.hue === 'number',
    updatedAt: venue.updatedAt ?? null,
    photos: venue.photos,
    week: venue.week,
    exceptions: venue.exceptions.filter(({ date }) => date >= toLocal(ctx.now, venue.timezone).date),
    closedToday: venue.closedOn === working,
    open: openState(venue, ctx.now),
    hidden: venue.hidden,
    inReview: venue.inReview,
    statement: venue.statement,
    pendingChange: venue.pendingChange,
    done: {
      photo: venue.photos.length > 0,
      hours: hasHours(venue),
      menu: hasMenu(ctx, venue.id),
      offer: ctx.db.by('offers', 'venueId', venue.id).some((offer) => offer.published && offer.removedAt === null),
      about: venue.about.pl.trim() !== '',
    },
  };
}

/** Is a stand of this venue usable now for a guest who is not from the team? */
export const tapHours = (ctx: Ctx, venue: VenueRow): boolean => !hasHours(venue) || openAround(venue, ctx.now, TAP.closedMarginMinutes);

