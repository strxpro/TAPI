/** My own small things: the nick, the counters, lists of places, wishes, where I am signed in. */
import type { Collection, Id, Wish, WishKind } from '../../contract';
import { COLLECTION, TEXT, WISH, WISH_LANGUAGES, cleanHandle, isHandle } from '../../../config/business';
import { deviceOf } from '../../device';
import { Check, forUsers, invalid, newId, newest, notFound, overLimit, plain, uniq, type Ctx, type Handlers, type UserCtx } from '../context';
import type { CollectionRow } from '../schema';
import { HOUR, iso } from '../time';
import { checkTown } from '../towns';
import { friendsOf } from '../rules/friends';
import { isTaken } from '../rules/handles';
import { visitsOf } from '../rules/people';
import { eventEnd, isListed, isPublic, isVisibleEvent, maySee, venueCard, venueRef } from '../rules/venues';
import { checkNear } from './city';

const THIS_PHONE = 'this';

/* ─── lists of places ─── */

const collectionView = (ctx: Ctx, row: CollectionRow): Collection => ({
  id: row.id, name: row.name, updatedAt: row.updatedAt,
  venues: row.venueIds.flatMap((id) => ctx.db.get('venues', id) ?? []).filter(isPublic).map(venueRef),
});
const myCollections = (ctx: UserCtx): CollectionRow[] => [...ctx.db.by('collections', 'personId', ctx.me.id)].sort(newest(({ updatedAt }) => updatedAt));
function myCollection(ctx: UserCtx, id: Id): CollectionRow {
  const row = ctx.db.get('collections', id);
  return row?.personId === ctx.me.id ? row : notFound();
}
const isPlace = (ctx: Ctx, id: unknown): id is Id => {
  const venue = typeof id === 'string' ? ctx.db.get('venues', id) : undefined;
  return venue !== undefined && maySee(ctx, venue);
};
const write = (ctx: UserCtx, row: Omit<CollectionRow, 'personId' | 'updatedAt'>, updatedAt = ctx.at): CollectionRow =>
  ctx.db.put('collections', { ...row, personId: ctx.me.id, updatedAt });
const oneLine = (name: string): string => name.trim().replace(/\s+/g, ' ');
function ensureRoom(ctx: UserCtx): void {
  if (myCollections(ctx).length >= COLLECTION.perPerson) overLimit('collections', COLLECTION.perPerson);
}

/* ─── wishes ─── */

const wishesOf = (ctx: UserCtx): Wish[] => [...ctx.db.by('wishes', 'personId', ctx.me.id)].sort(newest(({ at }) => at)).map(({ kind, value, venueId, at }) => ({ kind, value, ...(venueId && { venueId }), at }));

/** „Zaproś ten lokal”: a voice for a place from our list. Its name comes from the list, never from the phone. */
function wishVenue(ctx: UserCtx, venueId: Id | undefined, wanted: boolean): Wish[] {
  const venue = venueId ? ctx.db.get('venues', venueId) : null;
  const id = `${ctx.me.id}:venue:${venueId}`;
  // Taking the voice back works also when the place has come to TAPI or left the list in the meantime.
  if (!wanted) ctx.db.remove('wishes', id);
  else {
    if (!venue || !isPublic(venue) || !isListed(venue)) return notFound();
    if (!ctx.db.get('wishes', id)) {
      if (ctx.db.by('wishes', 'personId', ctx.me.id).filter((row) => row.kind === 'venue').length >= WISH.venues) return overLimit('wishes', WISH.venues);
      ctx.db.put('wishes', { id, personId: ctx.me.id, kind: 'venue', value: venue.name, venueId: venue.id, at: ctx.at });
    }
  }
  return wishesOf(ctx);
}

export const me: Handlers = forUsers({
  'profile.checkHandle'(ctx, { handle }) {
    const nick = cleanHandle(String(handle ?? ''));
    return { state: !isHandle(nick) ? 'format' : nick === ctx.me.handle ? 'mine' : isTaken(ctx, nick) ? 'taken' : 'free' };
  },
  'profile.counts'(ctx) {
    const { db, me: { id } } = ctx;
    const saved = db.by('saves', 'personId', id);
    return {
      savedVenues: saved.filter(({ type, thingId }) => type === 'venue' && isPublicId(ctx, thingId)).length,
      savedEvents: saved.flatMap(({ type, thingId }) => (type === 'event' ? (db.get('events', thingId) ?? []) : [])).filter((event) => eventEnd(event) > ctx.now && isVisibleEvent(ctx, event)).length,
      collections: db.by('collections', 'personId', id).length,
      coupons: db.by('claims', 'personId', id).filter(({ status }) => status === 'active').length,
      plans: db.by('plans', 'personId', id).length,
      bookings: db.by('bookings', 'personId', id).filter(({ status, startsAt }) => (status === 'pending' || status === 'confirmed') && startsAt > ctx.at).length,
      places: new Set(visitsOf(ctx, id).map(({ venueId }) => venueId)).size,
      friends: friendsOf(ctx, id).length,
    };
  },
  'profile.wishes': wishesOf,
  'profile.wish'(ctx, { kind, value, wanted, town: townId, venueId }) {
    const check = new Check();
    check.oneOf('kind', kind, ['city', 'language', 'venue'] satisfies WishKind[]);
    check.oneOf('wanted', wanted, [true, false]);
    if (kind === 'venue') {
      check.done();
      return wishVenue(ctx, venueId, wanted);
    }
    const said = check.text('value', value, WISH.cityName, { required: true }).replace(/\s+/g, ' ');
    if (kind === 'language' && said) check.oneOf('value', said, Object.keys(WISH_LANGUAGES));
    // „Kraków 30-001”, a link or a telephone is no city.
    if (kind === 'city' && said && !/^[\p{L}][\p{L}\p{M}\s'’.-]*$/u.test(said)) check.add('value', 'format');
    const town = kind === 'city' ? checkTown(check, townId) : null;
    check.done();
    const id = `${ctx.me.id}:${kind}:${plain(said)}`;
    const old = ctx.db.get('wishes', id);
    if (!wanted) ctx.db.remove('wishes', id);
    else if (old) ctx.db.patch('wishes', id, { town: town?.id ?? old.town });
    else {
      const most = kind === 'city' ? WISH.cities : WISH.languages;
      if (ctx.db.by('wishes', 'personId', ctx.me.id).filter((row) => row.kind === kind).length >= most) return overLimit('wishes', most);
      ctx.db.put('wishes', { id, personId: ctx.me.id, kind, value: said, ...(town && { town: town.id }), at: ctx.at });
    }
    return wishesOf(ctx);
  },

  'collections.list': (ctx) => myCollections(ctx).map((row) => collectionView(ctx, row)),
  'collections.get'(ctx, { collectionId, near }) {
    const check = new Check();
    const at = checkNear(check, 'near', near);
    check.done();
    const row = myCollection(ctx, collectionId);
    return { id: row.id, name: row.name, updatedAt: row.updatedAt, venues: row.venueIds.flatMap((id) => ctx.db.get('venues', id) ?? []).filter(isPublic).map((venue) => venueCard(ctx, venue, at)) };
  },
  'collections.save'(ctx, { collectionId, name, venueIds }) {
    const old = collectionId === undefined ? null : myCollection(ctx, collectionId);
    const check = new Check();
    const title = name === undefined && old ? old.name : oneLine(check.text('name', name, TEXT.roomName, { required: true }));
    if (venueIds !== undefined && !Array.isArray(venueIds)) check.add('venueIds', 'format');
    else if (venueIds && uniq(venueIds).length > COLLECTION.venues) check.add('venueIds', 'too_big');
    check.done();
    if (!old) ensureRoom(ctx);
    // A place that is gone in the meantime is left out, so that the rest can still be saved.
    const places = venueIds === undefined ? (old?.venueIds ?? []) : uniq(venueIds).filter((id) => isPlace(ctx, id));
    return collectionView(ctx, write(ctx, { id: old?.id ?? newId(ctx), name: title, venueIds: places }));
  },
  'collections.put'(ctx, { collectionId, venueId, inside }) {
    const row = myCollection(ctx, collectionId);
    if (typeof inside !== 'boolean') return invalid('inside', 'required');
    if (row.venueIds.includes(venueId) === inside) return collectionView(ctx, row);
    if (inside && !isPlace(ctx, venueId)) return notFound();
    if (inside && row.venueIds.length >= COLLECTION.venues) return overLimit('collections', COLLECTION.venues);
    return collectionView(ctx, write(ctx, { ...row, venueIds: inside ? [...row.venueIds, venueId] : row.venueIds.filter((id) => id !== venueId) }));
  },
  'collections.remove'(ctx, { collectionId }) {
    if (ctx.db.get('collections', collectionId)?.personId === ctx.me.id) ctx.db.remove('collections', collectionId);
    return { ok: true };
  },
  'collections.import'(ctx, { collections }) {
    if (!Array.isArray(collections) || collections.length > COLLECTION.perPerson) return invalid('collections', 'format');
    // From the last one, a moment apart: the first on the phone stays the first here.
    for (const [i, one] of [...collections].reverse().entries()) {
      const name = [...oneLine(String(one?.name ?? ''))].slice(0, TEXT.roomName).join('');
      if (!name || !Array.isArray(one.venueIds)) continue;
      const known = myCollections(ctx).find((row) => plain(row.name) === plain(name));
      const places = uniq([...(known?.venueIds ?? []), ...one.venueIds.filter((id) => isPlace(ctx, id))]).slice(0, COLLECTION.venues);
      if (known && places.length === known.venueIds.length) continue;
      if (!known) ensureRoom(ctx);
      write(ctx, { id: known?.id ?? newId(ctx), name: known?.name ?? name, venueIds: places }, iso(ctx.now + i));
    }
    return myCollections(ctx).map((row) => collectionView(ctx, row));
  },

  // The demo lives on one phone, so there is one device and nothing is made up around it.
  'account.devices'(ctx) {
    const at = ctx.db.get('session', 'me')?.at ?? ctx.me.createdAt;
    return [{ id: THIS_PHONE, ...deviceOf(typeof navigator === 'undefined' ? '' : navigator.userAgent), current: true, signedInAt: at, lastSeenAt: iso(Math.floor(ctx.now / HOUR) * HOUR) }];
  },
  'account.signOutDevice': () => notFound(),
  'account.signOutOthers': () => ({ signedOut: 0 }),
});

function isPublicId(ctx: Ctx, id: Id): boolean {
  const venue = ctx.db.get('venues', id);
  return venue !== undefined && isPublic(venue);
}

export const wishes: Handlers = forUsers({
  'admin.wishes.list'(ctx) {
    const groups = new Map<string, { kind: WishKind; value: string; people: number; firstAt: string; lastAt: string }>();
    for (const { kind, value, at } of ctx.db.all('wishes')) {
      const key = `${kind}:${plain(value)}`;
      const group = groups.get(key);
      if (!group) groups.set(key, { kind, value, people: 1, firstAt: at, lastAt: at });
      else {
        group.people++;
        // The first to say it decides how it is written.
        if (at < group.firstAt) Object.assign(group, { value, firstAt: at });
        if (at > group.lastAt) group.lastAt = at;
      }
    }
    return [...groups.values()].sort((a, b) => b.people - a.people || (a.lastAt < b.lastAt ? 1 : -1) || (a.value < b.value ? -1 : 1))
      .map(({ kind, value, people, lastAt }) => ({ kind, value, people, lastAt }));
  },
});
