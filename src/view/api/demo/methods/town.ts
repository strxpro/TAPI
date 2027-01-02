/** Followed venues, what is beside a place, the words under the search box, the numbers over the map, and venues that recommend each other. */
import type { FollowedVenue, Id, L10n, NearbyVenue, Recommendation, Recommendations, Suggestion, Town, VenueTrait } from '../../contract';
import { DAY_STARTS, FOLLOW, POPULAR, RECOMMEND, TOWN, TRAITS, VENUE_KINDS, fogCell } from '../../../config/business';
import { Check, fail, forUsers, notAllowed, notFound, overLimit, plain, type Ctx, type Handlers } from '../context';
import type { RecommendationRow, VenueRow } from '../schema';
import { DAY, instant, iso, workDayOf } from '../time';
import { openState } from '../rules/hours';
import { notifyTeam } from '../rules/notify';
import { isIn, visitsOf } from '../rules/people';
import { isMutual, isWishFor, mayTell, newsOf, recommendationOf, recommendedBy } from '../rules/town';
import { todayCards } from '../rules/today';
import { checkTown, inTown } from '../towns';
import { distanceM, eventEnd, eventTown, isPublic, isVisibleEvent, maySee, publicVenues, venueCard, venueRef } from '../rules/venues';
import { venueOf } from './biz.shared';
import { peopleHere } from './circle';
import { checkNear } from './city';

/* ─── the words under the search box ─── */

const SHOWN = 6;
const LETTERS = 2;
const bare = (text: string): string => plain(text).replace(/[^a-z0-9]+/g, ' ').trim();
/** 0: begins with it, 1: a word in it does, 2: only somewhere inside, `null`: not there. */
function rankOf(q: string, ...texts: string[]): number | null {
  const ranks = texts.map(bare).flatMap((text) => (text.startsWith(q) ? [0] : text.includes(` ${q}`) ? [1] : text.includes(q) ? [2] : []));
  return ranks.length ? Math.min(...ranks) : null;
}
const all = ({ pl, en, it }: L10n): string[] => [pl, en, it];

function suggest(ctx: Ctx, typed: unknown, town: Town | null): Suggestion[] {
  const q = bare(String(typed ?? '').slice(0, 100));
  if (q.length < LETTERS) return [];
  const found: { rank: number; order: number; name: string; row: Suggestion }[] = [];
  const add = (order: number, rank: number | null, name: string, row: () => Suggestion): void => {
    if (rank !== null) found.push({ rank, order, name: `${bare(name)} ${name}`, row: row() });
  };
  const venues = publicVenues(ctx, town);
  for (const venue of venues) add(0, rankOf(q, venue.name), `${venue.name} ${venue.id}`, () => ({ type: 'venue', venue: venueRef(venue), district: venue.district }));
  for (const event of ctx.db.all('events')) {
    if (event.cancelled || eventEnd(event) <= ctx.now || !isVisibleEvent(ctx, event) || !inTown({ town: eventTown(ctx, event) }, town)) continue;
    const place = event.place?.name ?? ctx.db.get('venues', event.venueId ?? '')?.name ?? '';
    add(1, rankOf(q, ...all(event.title)), `${event.startsAt} ${event.id}`, () => ({ type: 'event', id: event.id, title: event.title, startsAt: event.startsAt, place }));
  }
  const counted = <K extends string>(keys: K[]): Map<K, number> => keys.reduce((map, key) => map.set(key, (map.get(key) ?? 0) + 1), new Map<K, number>());
  for (const [kind, count] of counted(venues.map((venue) => venue.kind))) add(2, rankOf(q, ...all(VENUE_KINDS[kind])), kind, () => ({ type: 'kind', kind, count }));
  for (const [trait, count] of counted(venues.flatMap((venue) => venue.traits ?? []))) add(3, rankOf(q, ...all(TRAITS[trait].name)), trait, () => ({ type: 'trait', trait, count }));
  for (const [district, count] of counted(venues.flatMap((venue) => venue.district ?? []))) add(4, rankOf(q, district), district, () => ({ type: 'district', district, count }));
  return found.sort((a, b) => a.rank - b.rank || a.order - b.order || (a.name < b.name ? -1 : 1)).slice(0, SHOWN).map(({ row }) => row);
}

/* ─── beside a venue ─── */

function beside(ctx: Ctx, venue: VenueRow): { venue: VenueRow; why: NearbyVenue['why']; fromM: number }[] {
  const chosen = recommendedBy(ctx, venue.id).filter(({ refused }) => !refused).flatMap((row) => {
    const other = ctx.db.get('venues', row.otherId);
    return other && isPublic(other) ? [{ venue: other, why: isMutual(ctx, row) ? 'mutual' as const : 'recommends' as const, fromM: distanceM(venue, other) }] : [];
  });
  const taken = new Set([venue.id, ...chosen.map((row) => row.venue.id)]);
  const near = publicVenues(ctx).filter((other) => !taken.has(other.id) && !other.alcohol)
    .map((other) => ({ venue: other, why: 'near' as const, fromM: distanceM(venue, other) }))
    .filter(({ fromM }) => fromM <= RECOMMEND.nearM)
    .sort((a, b) => a.fromM - b.fromM || (a.venue.id < b.venue.id ? -1 : 1));
  return [...chosen, ...near].slice(0, RECOMMEND.beside);
}

/* ─── venues that recommend each other ─── */

function recommendations(ctx: Ctx, venue: VenueRow): Recommendations {
  const line = (row: RecommendationRow, otherId: Id): Recommendation[] => {
    const other = ctx.db.get('venues', otherId);
    if (!other || other.removedAt !== null) return [];
    return [{ venue: venueRef(other), district: other.district, since: row.at, mutual: isMutual(ctx, row), refused: row.refused, shown: row.on && !row.refused && isPublic(venue) && isPublic(other) }];
  };
  return {
    max: RECOMMEND.max,
    mine: recommendedBy(ctx, venue.id).flatMap((row) => line(row, row.otherId)),
    theirs: ctx.db.by('recommendations', 'otherId', venue.id)
      // One that was refused stays on the list also when the other venue has taken it back: only here it can be allowed again.
      .filter(({ on, refused }) => on || refused)
      .sort((a, b) => (a.at === b.at ? (a.venueId < b.venueId ? 1 : -1) : a.at < b.at ? 1 : -1))
      .flatMap((row) => line(row, row.venueId)),
  };
}

export const town: Handlers = {
  'venues.nearby'(ctx, { venueId, near }) {
    const check = new Check();
    const at = checkNear(check, 'near', near);
    check.done();
    const venue = ctx.db.get('venues', venueId);
    if (!venue || !maySee(ctx, venue)) return notFound();
    return beside(ctx, venue).map(({ venue: other, why, fromM }) => ({ venue: venueCard(ctx, other, at), why, fromM }));
  },

  'search.suggest'(ctx, { q, town: id }) {
    const check = new Check();
    const place = checkTown(check, id);
    check.done();
    return suggest(ctx, q, place);
  },

  'towns.get'(ctx, { town: id }) {
    const check = new Check();
    if (id === undefined || id === null) check.add('town', 'required');
    const place = checkTown(check, id);
    check.done();
    if (!place) return notFound();
    const venues = publicVenues(ctx, place).length;
    const nearest = venues ? [] : publicVenues(ctx).map((venue) => ({ venue, fromM: distanceM(place, venue) }))
      .sort((a, b) => a.fromM - b.fromM || (a.venue.id < b.venue.id ? -1 : 1)).slice(0, TOWN.nearest);
    return {
      town: place, venues,
      events: ctx.db.all('events').filter((event) => !event.cancelled && eventEnd(event) > ctx.now && isVisibleEvent(ctx, event) && inTown({ town: eventTown(ctx, event) }, place)).length,
      nearest: nearest.map(({ venue, fromM }) => ({ venue: venueCard(ctx, venue), fromM })),
      wished: ctx.me !== null && ctx.db.by('wishes', 'personId', ctx.me.id).some((wish) => isWishFor(wish, place)),
    };
  },

  'today.cards'(ctx, { near, town: id }) {
    const check = new Check();
    const at = checkNear(check, 'near', near);
    const place = checkTown(check, id);
    check.done();
    const { me } = ctx;
    const here = me ? peopleHere({ ...ctx, me }, place).flatMap(({ person, venue }) => (venue ? [{ person, venueId: venue.id }] : [])) : [];
    return todayCards(ctx, place, place?.timezone, here, at);
  },

  'map.stats'(ctx, { town: id }) {
    const check = new Check();
    const place = checkTown(check, id);
    check.done();
    const venues = publicVenues(ctx, place);
    const today = iso(instant(workDayOf(ctx.now, place?.timezone), DAY_STARTS, place?.timezone));
    const here = (venueId: Id | null): boolean => isIn(ctx, venueId, place);
    const guests = new Set(ctx.db.all('taps').flatMap((tap) => (tap.at >= today && !tap.test && tap.personId !== null && here(tap.venueId) ? [tap.personId] : []))).size;
    const { me } = ctx;
    const cells = new Set(me ? ctx.db.by('taps', 'personId', me.id).filter(({ venueId }) => here(venueId)).map(({ cell }) => cell) : []);
    const visits = me ? visitsOf(ctx, me.id).filter(({ venueId }) => here(venueId)) : [];
    return {
      city: { venues: venues.length, openNow: venues.filter((venue) => openState(venue, ctx.now).open).length, guestsToday: guests >= POPULAR.minGuests ? guests : null },
      my: me ? {
        quarters: { seen: cells.size, all: new Set([...venues.map(({ lat, lng }) => fogCell(lat, lng)), ...cells]).size },
        venues: new Set(visits.map(({ venueId }) => venueId)).size,
        visits: visits.length,
        saved: ctx.db.by('saves', 'personId', me.id).filter(({ type, thingId }) => type === 'venue' && isShown(ctx, thingId) && here(thingId)).length,
        followed: ctx.db.by('follows', 'personId', me.id).filter(({ venueId }) => isShown(ctx, venueId) && here(venueId)).length,
        discoveryPoints: ctx.db.by('ledger', 'personId', me.id).filter(({ reason, venueId }) => reason === 'first_visit' && here(venueId)).reduce((sum, { points }) => sum + points, 0),
      } : null,
    };
  },

  ...forUsers({
    'follows.list'(ctx, { near }) {
      const check = new Check();
      const at = checkNear(check, 'near', near);
      check.done();
      const since = iso(ctx.now - FOLLOW.listDays * DAY);
      const items = ctx.db.by('follows', 'personId', ctx.me.id).flatMap((follow): FollowedVenue[] => {
        const venue = ctx.db.get('venues', follow.venueId);
        if (!venue || !isPublic(venue)) return [];
        const [last] = newsOf(ctx, venue).filter((item) => item.at > since);
        // Only what came after I began to follow, and after I last looked, is new to me.
        const looked = ctx.me.followsSeenAt && ctx.me.followsSeenAt > follow.at ? ctx.me.followsSeenAt : follow.at;
        return [{
          venue: venueCard(ctx, venue, at), since: follow.at, notify: follow.notifyAt !== null,
          news: last ? { kind: last.kind, id: last.id, title: last.title, at: last.at, isNew: last.at > looked } : null,
        }];
      });
      const when = ({ news, since: from }: FollowedVenue): string => (news ? `1${news.at}` : `0${from}`);
      items.sort((a, b) => (when(a) === when(b) ? (a.venue.id < b.venue.id ? -1 : 1) : when(a) < when(b) ? 1 : -1));
      return { items, fresh: items.filter(({ news }) => news?.isNew).length };
    },
    'follows.set'(ctx, { venueId, following, notify }) {
      const check = new Check();
      check.oneOf('following', following, [true, false]);
      if (notify !== undefined) check.oneOf('notify', notify, [true, false]);
      check.done();
      const id = `${ctx.me.id}:${venueId}`;
      const old = ctx.db.get('follows', id);
      if (!following) {
        if (old) ctx.db.remove('follows', id);
        return { following: false, notify: false };
      }
      const venue = ctx.db.get('venues', venueId);
      if (!venue || !maySee(ctx, venue)) return notFound();
      if (!old && ctx.db.by('follows', 'personId', ctx.me.id).length >= FOLLOW.max) return overLimit('follows', FOLLOW.max);
      const bell = notify ?? (old ? old.notifyAt !== null : false);
      ctx.db.put('follows', { id, personId: ctx.me.id, venueId, at: old?.at ?? ctx.at, notifyAt: bell ? (old?.notifyAt ?? ctx.at) : null });
      return { following: true, notify: bell };
    },
    'follows.seen'(ctx) {
      ctx.db.patch('people', ctx.me.id, { followsSeenAt: ctx.at });
      return { ok: true };
    },

    'biz.recommend.list': (ctx, { venueId }) => recommendations(ctx, venueOf(ctx, { venueId })),
    'biz.recommend.set'(ctx, { venueId, otherId, on }) {
      const venue = venueOf(ctx, { venueId });
      const check = new Check();
      check.oneOf('on', on, [true, false]);
      check.done();
      const old = recommendationOf(ctx, venue.id, otherId);
      if (!on) {
        if (old?.on) ctx.db.patch('recommendations', old.id, { on: false });
        return recommendations(ctx, venue);
      }
      const other = ctx.db.get('venues', otherId);
      if (!other || other.id === venue.id || !isPublic(other)) return notFound();
      if (old?.refused) return notAllowed('state');
      if (old?.on) return recommendations(ctx, venue);
      const now = recommendedBy(ctx, venue.id);
      if (now.length >= RECOMMEND.max) return overLimit('recommended', RECOMMEND.max);
      const tell = (old?.toldAt ?? null) === null && isPublic(venue) && mayTell(ctx, venue.id);
      ctx.db.put('recommendations', {
        id: `${venue.id}:${other.id}`, venueId: venue.id, otherId: other.id, on: true, place: Math.max(0, ...now.map(({ place }) => place)) + 1, at: ctx.at, refused: false,
        toldAt: tell ? ctx.at : (old?.toldAt ?? null),
      });
      if (tell) notifyTeam(ctx, other, { kind: 'biz_recommended', link: { to: 'biz_venue', venueId: other.id }, vars: { other: venue.name, venue: other.name } }, true);
      return recommendations(ctx, venue);
    },
    'biz.recommend.arrange'(ctx, { venueId, otherIds }) {
      const venue = venueOf(ctx, { venueId });
      if (!Array.isArray(otherIds)) return fail('invalid', { fields: { otherIds: 'required' } });
      const rows = recommendations(ctx, venue).mine.map((line) => line.venue.id);
      if (otherIds.length !== rows.length || new Set(otherIds).size !== rows.length || !otherIds.every((id) => rows.includes(id))) return fail('conflict', { reason: 'changed', id: null });
      otherIds.forEach((id, n) => ctx.db.patch('recommendations', `${venue.id}:${id}`, { place: n + 1 }));
      return recommendations(ctx, venue);
    },
    'biz.recommend.refuse'(ctx, { venueId, otherId, refused }) {
      const venue = venueOf(ctx, { venueId });
      const check = new Check();
      check.oneOf('refused', refused, [true, false]);
      check.done();
      const row = recommendationOf(ctx, otherId, venue.id);
      if (!row || (!row.on && !row.refused)) return notFound();
      if (row.refused !== refused) ctx.db.patch('recommendations', row.id, { refused });
      return recommendations(ctx, venue);
    },
  }),
};

const isShown = (ctx: Ctx, venueId: Id): boolean => {
  const venue = ctx.db.get('venues', venueId);
  return venue !== undefined && isPublic(venue);
};

/** Each once, in the order of the closed list. */
export const traitsOf = (chosen: readonly VenueTrait[]): VenueTrait[] => (Object.keys(TRAITS) as VenueTrait[]).filter((trait) => chosen.includes(trait));
