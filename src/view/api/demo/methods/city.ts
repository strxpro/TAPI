import type { EventKind, InterestId, LatLng, VenueCard } from '../../contract';
import { DIET_WORDS } from '../../diet';
import { CARDS, EVENT_KINDS, INTERESTS, TRAITS, VENUE_KINDS } from '../../../config/business';
import { Check, fail, forUsers, notFound, page, pageSize, plain, type Ctx, type Handlers } from '../context';
import type { VenueRow } from '../schema';
import { dateOf, instant, isDate, iso, addDays, ms } from '../time';
import {
  contactCard, distanceM, eventCard, eventDetail, eventEnd, eventTown, firstOffer, followOf, guestsLately, hueOf, isFresh, isListed, isPublic, isReachable, isSaved, isVisibleEvent, limitsOf, ratingOf, remindOf, liveStories, maySee, publicVenues, sawStory, storyView,
  marksOf, venueCard, venueDetail, venueRef,
} from '../rules/venues';
import { openState } from '../rules/hours';
import { lotOf } from '../rules/today';
import { checkTown, inTown } from '../towns';

/** Locations are used for the answer and forgotten. */
export function checkNear(check: Check, field: string, near: LatLng | undefined | null): LatLng | undefined {
  if (near === undefined || near === null) return undefined;
  const ok = (value: unknown, limit: number) => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit;
  if (!ok(near.lat, 90) || !ok(near.lng, 180)) check.add(field, 'format');
  return { lat: near.lat, lng: near.lng };
}

/** Everything the search box looks through. */
function words(ctx: Ctx, venue: VenueRow): string {
  const sections = ctx.db.get('menus', venue.id)?.sections ?? [];
  const dishes = sections.flatMap(({ name: section, items }) => [...Object.values(section), ...items.flatMap(({ name }) => [name.pl, name.en, name.it])]);
  const diets = [...new Set(sections.flatMap(({ items }) => items.flatMap(({ diet }) => diet)))].map((diet) => DIET_WORDS[diet]);
  const { pl, en, it } = VENUE_KINDS[venue.kind];
  const own = venue.kindName ? Object.values(venue.kindName) : [];
  const traits = (venue.traits ?? []).flatMap((trait) => Object.values(TRAITS[trait].name));
  return plain([venue.name, venue.listing?.fullName ?? '', pl, en, it, ...own, ...traits, venue.district ?? '', venue.tagline.pl, venue.tagline.en, venue.tagline.it, ...diets, ...dishes].join(' · '));
}
const matches = (text: string, q: string): boolean => plain(q).split(/\s+/).filter(Boolean).every((word) => text.includes(word));

export const likes = (interests: readonly InterestId[], venue: VenueRow): number => interests.filter((id) => INTERESTS[id].kinds.includes(venue.kind)).length;

const needMe = (ctx: Ctx): void => {
  if (!ctx.me) fail('not_signed_in', {});
};
const inDistrict = (venue: VenueRow | undefined, district: string | undefined): boolean => !district || plain(venue?.district ?? '') === plain(String(district).trim());
const hasEvent = (ctx: Ctx, venue: VenueRow): boolean =>
  ctx.db.by('events', 'venueId', venue.id).some((event) => !event.cancelled && eventEnd(event) > ctx.now && isVisibleEvent(ctx, event));

/** A place from our list has no offers to be judged by: the one we know more about comes first. */
const known = (ctx: Ctx, venue: VenueRow): number =>
  (isListed(venue) ? (venue.logo ? 2 : 0) + (ctx.db.get('menus', venue.id)?.sections.length ? 1 : 0) : 0);

/** Order of „Miasto”: open first, then what the person likes, an offer, near. The same answer for the same question. */
function smart(ctx: Ctx, venues: VenueRow[], near: LatLng | undefined, size: number): { venue: VenueRow; sponsored: boolean }[] {
  const score = (venue: VenueRow): number =>
    (openState(venue, ctx.now).open ? 100 : 0) + likes(ctx.me?.interests ?? [], venue) * 10 + (firstOffer(ctx, venue) ? 5 : 0) + known(ctx, venue) - (near ? Math.min(20, distanceM(near, venue) / 250) : 0);
  // Where we know real places, the invented ones of the demo wait behind them.
  const invented = venues.filter((venue) => marksOf(venue).sample);
  if (invented.length && venues.some(isListed)) return [...smart(ctx, venues.filter((venue) => !marksOf(venue).sample), near, size), ...smart(ctx, invented, near, size)];
  const ranked = venues.map((venue) => ({ venue, score: score(venue) })).sort((a, b) => b.score - a.score || (a.venue.id < b.venue.id ? -1 : 1));
  const paid = ranked.filter(({ venue }) => limitsOf(ctx, venue).sponsored).map(({ venue }) => venue);
  const rest = ranked.map(({ venue }) => venue).filter((venue) => !paid.includes(venue));
  const order: { venue: VenueRow; sponsored: boolean }[] = [];
  // One highlighted place at the top of every page, never two next to each other.
  while (paid.length || rest.length) {
    const highlighted = order.length % size === 0 ? paid.shift() : undefined;
    const next = highlighted ?? rest.shift() ?? paid.shift();
    if (next) order.push({ venue: next, sponsored: highlighted !== undefined });
  }
  return order;
}

export const city: Handlers = {
  'venues.list'(ctx, args) {
    const check = new Check();
    const near = checkNear(check, 'near', args.near);
    const town = checkTown(check, args.town);
    if (args.sort === 'near' && !near) check.add('near', 'required');
    if (args.minRating !== undefined && !(typeof args.minRating === 'number' && args.minRating >= 1 && args.minRating <= 5)) check.add('minRating', 'format');
    if (args.traits !== undefined && (!Array.isArray(args.traits) || args.traits.some((trait) => !(trait in TRAITS)))) check.add('traits', 'unknown');
    check.done();
    if (args.followed) needMe(ctx);
    const q = String(args.q ?? '').slice(0, 100);
    const found = publicVenues(ctx, town).filter((venue) =>
      (!args.kinds?.length || args.kinds.includes(venue.kind))
      && (!args.moods?.length || venue.moods.some((mood) => args.moods?.includes(mood)))
      && (!args.maxPriceLevel || (venue.priceLevel !== null && venue.priceLevel <= args.maxPriceLevel))
      && (!args.withinM || !near || distanceM(near, venue) <= args.withinM)
      && (!args.openNow || openState(venue, ctx.now).open)
      && inDistrict(venue, args.district)
      && (!args.traits?.length || (venue.traits ?? []).some((trait) => args.traits?.includes(trait)))
      && (!args.followed || followOf(ctx, venue.id) !== undefined)
      && (!args.minRating || (ratingOf(ctx, venue.id)?.average ?? 0) >= args.minRating)
      && (!args.hasEvent || hasEvent(ctx, venue))
      && (!q.trim() || matches(words(ctx, venue), q)));
    const size = pageSize(args);
    const sort = args.sort ?? 'smart';
    let order: { venue: VenueRow; sponsored?: boolean }[] = found.map((venue) => ({ venue }));
    const cards = new Map<string, VenueCard>();
    const card = (venue: VenueRow): VenueCard => {
      const known = cards.get(venue.id) ?? venueCard(ctx, venue, near);
      cards.set(venue.id, known);
      return known;
    };
    if (args.hasOffer) order = order.filter(({ venue }) => card(venue).offer !== null);
    if (args.takesBookings) order = order.filter(({ venue }) => card(venue).takesBookings);
    if (sort === 'smart') order = smart(ctx, order.map(({ venue }) => venue), near, size);
    else {
      const rank = (venue: VenueRow): number => {
        if (sort === 'near') return near ? distanceM(near, venue) : 0;
        if (sort === 'new') return -ms(venue.publicSince ?? venue.createdAt);
        if (sort === 'cheap') return venue.priceLevel ?? 9;
        if (sort === 'popular' && card(venue).popular) return -1_000 - guestsLately(ctx, venue.id);
        const rating = card(venue).rating;
        // A single five does not beat a long row of good reviews.
        return rating ? -((rating.average * rating.count + 4 * 3) / (rating.count + 3)) : 0;
      };
      const ranks = new Map(order.map(({ venue }) => [venue.id, rank(venue)]));
      order.sort((a, b) => (ranks.get(a.venue.id) ?? 0) - (ranks.get(b.venue.id) ?? 0) || (a.venue.id < b.venue.id ? -1 : 1));
    }
    return { ...page(order, args, ({ venue }) => venue.id, ({ venue, sponsored }) => (sponsored === undefined ? card(venue) : { ...card(venue), sponsored })), total: order.length };
  },

  'venues.pins'(ctx, args) {
    const check = new Check();
    const town = checkTown(check, args.town);
    check.done();
    const visited = new Set(ctx.me ? ctx.db.by('taps', 'personId', ctx.me.id).map((tap) => tap.venueId) : []);
    return publicVenues(ctx, town).slice(0, 1000).map((venue) => ({
      id: venue.id, name: venue.name, kind: venue.kind, lat: venue.lat, lng: venue.lng, open: openState(venue, ctx.now).open, why: openState(venue, ctx.now).why,
      offer: firstOffer(ctx, venue) !== null, sponsored: limitsOf(ctx, venue).sponsored, visited: visited.has(venue.id),
      district: venue.district, traits: venue.traits ?? [], rating: ratingOf(ctx, venue.id)?.average ?? null, cover: venue.photos[0] ?? null,
      followed: followOf(ctx, venue.id) !== undefined, saved: isSaved(ctx, 'venue', venue.id), isNew: isFresh(ctx, venue), hue: hueOf(venue), logo: venue.logo ?? null, ...marksOf(venue),
    }));
  },

  'venues.get'(ctx, args) {
    const check = new Check();
    const near = checkNear(check, 'near', args.near);
    check.done();
    const venue = 'venueId' in args ? ctx.db.get('venues', args.venueId) : ctx.db.by('venues', 'slug', args.slug)[0];
    return venue && maySee(ctx, venue) ? venueDetail(ctx, venue, near) : notFound();
  },

  'venues.menu'(ctx, { venueId }) {
    const venue = ctx.db.get('venues', venueId);
    if (!venue || !maySee(ctx, venue)) return notFound();
    return ctx.db.get('menus', venueId)?.sections ?? [];
  },

  'venues.surprise'(ctx, args) {
    const check = new Check();
    const near = checkNear(check, 'near', args.near);
    const town = checkTown(check, args.town);
    check.done();
    const open = publicVenues(ctx, town).filter((venue) =>
      !venue.alcohol && openState(venue, ctx.now).open && (!args.kinds?.length || args.kinds.includes(venue.kind)) && !args.notIds?.includes(venue.id));
    // With a location: one of the five nearest, otherwise the draw would send people across the city.
    if (near) open.sort((a, b) => distanceM(near, a) - distanceM(near, b)).splice(5);
    const [byte = 0] = ctx.random(1);
    const real = open.filter(isListed);
    const from = real.length ? real : open;
    const drawn = from[Math.floor((byte / 256) * from.length)];
    return drawn ? venueCard(ctx, drawn, near) : null;
  },

  'venues.cards'(ctx, args) {
    const check = new Check();
    const near = checkNear(check, 'near', args.near);
    const limit = args.limit === undefined ? CARDS.shown : check.int('limit', args.limit, 1, CARDS.max);
    const town = checkTown(check, args.town);
    check.done();
    const date = dateOf(ctx.now, town?.timezone);
    const drawn = publicVenues(ctx, town).filter((venue) => isReachable(venue) && !venue.alcohol).map((venue) => ({ venue, open: openState(venue, ctx.now).open, lot: lotOf(`${date}:${venue.id}`) }));
    drawn.sort((a, b) => Number(b.open) - Number(a.open) || a.lot - b.lot);
    return { date, cards: drawn.slice(0, limit).map(({ venue }) => contactCard(ctx, venue, near)) };
  },

  'events.list'(ctx, args) {
    const check = new Check();
    const near = checkNear(check, 'near', args.near);
    if (args.from !== undefined && !isDate(args.from)) check.add('from', 'format');
    if (args.to !== undefined && !isDate(args.to)) check.add('to', 'format');
    const town = checkTown(check, args.town);
    check.done();
    if (args.followed) needMe(ctx);
    const from = args.from ? iso(instant(args.from, '00:00', town?.timezone)) : '';
    const to = args.to ? iso(instant(addDays(args.to, 1), '00:00', town?.timezone)) : '9';
    const q = String(args.q ?? '').slice(0, 100);
    const rows = ctx.db.all('events')
      .filter((event) => eventEnd(event) > ctx.now && !event.cancelled && isVisibleEvent(ctx, event)
        // Something that began earlier and still goes on belongs to these days as well.
        && iso(eventEnd(event)) > from && event.startsAt < to
        && inTown({ town: eventTown(ctx, event) }, town)
        && (!args.kinds?.length || args.kinds.includes(event.kind))
        && (!args.free || event.priceGrosze === 0)
        && (!args.followed || (event.venueId !== null && followOf(ctx, event.venueId) !== undefined))
        && (!args.district || (event.venueId !== null && inDistrict(ctx.db.get('venues', event.venueId), args.district))))
      .map((event) => eventCard(ctx, event, near))
      .filter((card) => {
        if (!q.trim()) return true;
        const kind = EVENT_KINDS[card.kind as EventKind];
        return matches(plain([card.title.pl, card.title.en, card.title.it, card.place.name, card.district ?? '', kind.pl, kind.en, kind.it].join(' · ')), q);
      })
      .sort((a, b) => (a.startsAt === b.startsAt ? (a.id < b.id ? -1 : 1) : a.startsAt < b.startsAt ? -1 : 1));
    return { ...page(rows, args, (card) => card.id, (card) => card), total: rows.length };
  },

  'events.get'(ctx, { eventId, near }) {
    const check = new Check();
    const at = checkNear(check, 'near', near);
    check.done();
    const event = ctx.db.get('events', eventId);
    return event && isVisibleEvent(ctx, event) ? eventDetail(ctx, event, at) : notFound();
  },

  'stories.list'(ctx, { venueId, near, town: townId }) {
    const check = new Check();
    const at = checkNear(check, 'near', near);
    const town = checkTown(check, townId);
    check.done();
    return publicVenues(ctx, town)
      .filter((venue) => venueId === undefined || venue.id === venueId)
      .map((venue) => ({ venue, rows: liveStories(ctx, venue) }))
      .filter(({ rows }) => rows.length > 0)
      .map(({ venue, rows }) => ({
        ring: { venue: venueRef(venue), stories: rows.map((story) => storyView(ctx, story)), allSeen: rows.every((story) => sawStory(ctx, story.id)) },
        rank: at ? distanceM(at, venue) : -ms(rows.at(-1)?.publishedAt ?? ctx.at),
      }))
      .sort((a, b) => Number(a.ring.allSeen) - Number(b.ring.allSeen) || a.rank - b.rank)
      .slice(0, 30)
      .map(({ ring }) => ring);
  },

  'stories.seen'(ctx, { storyIds }) {
    if (ctx.me && Array.isArray(storyIds)) {
      for (const storyId of storyIds.slice(0, 100)) {
        const id = `${ctx.me.id}:${storyId}`;
        if (ctx.db.get('stories', storyId) && !ctx.db.get('storySeen', id)) ctx.db.put('storySeen', { id, personId: ctx.me.id, storyId });
      }
    }
    return { ok: true };
  },

  ...forUsers({
    'saves.list'(ctx, { near }) {
      const check = new Check();
      const at = checkNear(check, 'near', near);
      check.done();
      const saved = [...ctx.db.by('saves', 'personId', ctx.me.id)].sort((a, b) => (a.at < b.at ? 1 : -1));
      return {
        venues: saved.filter(({ type }) => type === 'venue').flatMap(({ thingId }) => ctx.db.get('venues', thingId) ?? []).filter(isPublic).map((venue) => venueCard(ctx, venue, at)),
        events: saved.filter(({ type }) => type === 'event').flatMap(({ thingId }) => ctx.db.get('events', thingId) ?? [])
          .filter((event) => eventEnd(event) > ctx.now && isVisibleEvent(ctx, event))
          .sort((a, b) => (a.startsAt < b.startsAt ? -1 : 1))
          .map((event) => eventCard(ctx, event, at)),
      };
    },
    'saves.set'(ctx, { type, id, saved, remind, going }) {
      const check = new Check();
      check.oneOf('type', type, ['venue', 'event']);
      check.oneOf('saved', saved, [true, false]);
      if (remind !== undefined) check.oneOf('remind', remind, [true, false]);
      if (going !== undefined) check.oneOf('going', going, [true, false]);
      check.done();
      const key = `${ctx.me.id}:${type}:${id}`;
      if (!saved) {
        ctx.db.remove('saves', key);
        return { saved: false, remindAt: null, ...(type === 'event' && { going: false }) };
      }
      const venue = type === 'venue' ? ctx.db.get('venues', id) : undefined;
      const event = type === 'event' ? ctx.db.get('events', id) : undefined;
      if (!(venue && maySee(ctx, venue)) && !(event && isVisibleEvent(ctx, event))) return notFound();
      if (event && going && (event.cancelled || eventEnd(event) <= ctx.now)) return fail('expired', { at: event.cancelled ? null : iso(eventEnd(event)) });
      const old = ctx.db.get('saves', key);
      ctx.db.put('saves', { ...(old ?? { id: key, personId: ctx.me.id, type, thingId: id, at: ctx.at }), ...(event && remind !== undefined ? { remind } : {}), ...(event && going !== undefined ? { goingAt: going ? (old?.goingAt ?? ctx.at) : undefined } : {}) });
      return { saved: true, remindAt: event ? remindOf(ctx, event) : null, ...(event && { going: ctx.db.get('saves', key)?.goingAt !== undefined }) };
    },
  }),
};
