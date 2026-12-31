/** Friends by a nick, who is somewhere right now, and the number on the tab. The old part of friends is in `friends.ts`. */
import type { FoundPerson, FriendAsk, HereNow, Id, Person } from '../../contract';
import { FRIENDS, cleanHandle } from '../../../config/business';
import { firstName } from '../../talk';
import { count, ensureBelow, fail, forUsers, invalid, localeOf, newId, newest, notFound, overLimit, strangerName, type Ctx, type Handlers, type UserCtx } from '../context';
import { DAY, HOUR, iso, isIso, ms } from '../time';
import type { FriendAskRow, PersonRow } from '../schema';
import { areFriends, befriend, eitherBlocks, friendsOf } from '../rules/friends';
import { byHandle } from '../rules/handles';
import { notify } from '../rules/notify';
import { isAsleep, needFlag, personView, visitsOf } from '../rules/people';
import { endHere, hereOf, myTalks } from '../rules/talks';
import { isPublic, venueRef } from '../rules/venues';
import { friendView } from './friends';
import { talks } from './talks';

/** What somebody who is not my friend yet looks like to me. */
const strangerView = (ctx: Ctx, person: PersonRow): Person => ({ id: person.id, name: strangerName(person, localeOf(ctx)), avatar: person.avatar });

const isOpen = (ctx: Ctx, row: FriendAskRow): boolean => row.at > iso(ctx.now - FRIENDS.askDays * DAY);
const askOf = (ctx: Ctx, from: Id, to: Id): FriendAskRow | undefined => ctx.db.by('friendAsks', 'personId', from).find((row) => row.toId === to && isOpen(ctx, row));

function stateOf(ctx: UserCtx, person: PersonRow): FoundPerson['state'] {
  if (person.id === ctx.me.id) return 'me';
  if (areFriends(ctx, ctx.me.id, person.id)) return 'friend';
  if (askOf(ctx, person.id, ctx.me.id)?.state === 'waiting') return 'asks';
  const mine = askOf(ctx, ctx.me.id, person.id);
  return mine && mine.state !== 'taken_back' ? 'asked' : 'stranger';
}

function find(ctx: UserCtx, typed: unknown): { person: PersonRow; found: FoundPerson } | null {
  const handle = cleanHandle(String(typed ?? ''));
  ensureBelow(ctx, ctx.me.id, 'handle', HOUR, 'lookups', FRIENDS.findsPerHour);
  count(ctx, ctx.me.id, 'handle');
  const person = handle ? byHandle(ctx, handle) : undefined;
  if (!person || person.blocked || person.terms === null || isAsleep(person) || eitherBlocks(ctx, ctx.me.id, person.id)) return null;
  const state = stateOf(ctx, person);
  // Switched off means: strangers do not find me. Those I know or have asked myself do.
  if (state === 'stranger' && person.privacy.findableByHandle === false) return null;
  return { person, found: { person: state === 'friend' || state === 'me' ? personView(person) : strangerView(ctx, person), handle, state } };
}

const askView = (ctx: Ctx, row: FriendAskRow, other: PersonRow): FriendAsk => ({ id: row.id, person: strangerView(ctx, other), handle: other.handle ?? null, at: row.at });
const asksToMe = (ctx: UserCtx): { row: FriendAskRow; person: PersonRow }[] =>
  ctx.db.by('friendAsks', 'toId', ctx.me.id).filter((row) => row.state === 'waiting' && isOpen(ctx, row)).sort(newest(({ at }) => at)).flatMap((row) => {
    const person = ctx.db.get('people', row.personId);
    return person && !person.blocked && !isAsleep(person) ? [{ row, person }] : [];
  });

function hereNow(ctx: Ctx, personId: Id, reader: Id): HereNow | null {
  for (const { row, content, until } of hereOf(ctx, personId, reader)) {
    const venue = content.venueId === null ? undefined : ctx.db.get('venues', content.venueId);
    const point = venue && isPublic(venue) ? venue : content.point;
    if (point) return { talkId: row.roomId, messageId: row.id, venue: venue ? venueRef(venue) : null, lat: point.lat, lng: point.lng, since: row.at, until };
  }
  return null;
}

export const circle: Handlers = forUsers({
  'friends.invited': (ctx) =>
    ctx.db.by('friends', 'personId', ctx.me.id)
      .filter(({ friendId, invitedBy }) => invitedBy === ctx.me.id && areFriends(ctx, ctx.me.id, friendId))
      .sort((a, b) => (a.since < b.since ? 1 : -1)).slice(0, FRIENDS.invitedShown)
      .flatMap(({ friendId, since }) => {
        const person = ctx.db.get('people', friendId);
        return person ? [{ person: personView(person), since, visited: visitsOf(ctx, person.id).length > 0 }] : [];
      }),

  'friends.find'(ctx, { handle }) {
    needFlag(ctx, 'friends');
    return find(ctx, handle)?.found ?? null;
  },
  'friends.ask'(ctx, { handle }) {
    needFlag(ctx, 'friends');
    const { person, found } = find(ctx, handle) ?? notFound();
    switch (found.state) {
      case 'me': return notFound();
      case 'friend': case 'asked': return found;
      case 'asks':
        befriend(ctx, person.id);
        notify(ctx, { to: person.id, kind: 'friend_joined', link: { to: 'friends' }, vars: { name: firstName(ctx.me.name) } });
        return { person: personView(person), handle: found.handle, state: 'friend' };
      case 'stranger': {
        const waiting = ctx.db.by('friendAsks', 'personId', ctx.me.id).filter((row) => row.state !== 'taken_back' && isOpen(ctx, row));
        if (waiting.length >= FRIENDS.asks) return overLimit('friend_asks', FRIENDS.asks);
        // Taken back and asked again: it waits as before, and does not ring for the second time.
        const before = askOf(ctx, ctx.me.id, person.id);
        if (before) ctx.db.patch('friendAsks', before.id, { state: 'waiting' });
        else {
          ctx.db.put('friendAsks', { id: newId(ctx), personId: ctx.me.id, toId: person.id, at: ctx.at, state: 'waiting' });
          notify(ctx, { to: person.id, kind: 'friend_ask', link: { to: 'friends' }, vars: { name: firstName(ctx.me.name) } });
        }
        return { ...found, state: 'asked' };
      }
    }
  },
  'friends.asks': (ctx) => ({
    toMe: asksToMe(ctx).map(({ row, person }) => askView(ctx, row, person)),
    mine: ctx.db.by('friendAsks', 'personId', ctx.me.id).filter((row) => row.state !== 'taken_back' && isOpen(ctx, row)).sort(newest(({ at }) => at)).flatMap((row) => {
      const person = ctx.db.get('people', row.toId);
      return person ? [askView(ctx, row, person)] : [];
    }),
  }),
  'friends.answer'(ctx, { askId, accept }) {
    needFlag(ctx, 'friends');
    if (typeof accept !== 'boolean') return invalid('accept', 'required');
    const row = ctx.db.get('friendAsks', askId);
    const person = row && ctx.db.get('people', row.personId);
    if (!row || !person || row.toId !== ctx.me.id || row.state === 'taken_back' || !isOpen(ctx, row)) return notFound();
    if (!accept) {
      ctx.db.patch('friendAsks', row.id, { state: 'refused' });
      return { friend: null };
    }
    befriend(ctx, person.id);
    notify(ctx, { to: person.id, kind: 'friend_joined', link: { to: 'friends' }, vars: { name: firstName(ctx.me.name) } });
    return { friend: friendView(ctx, person, ctx.at) };
  },
  'friends.cancelAsk'(ctx, { askId }) {
    const row = ctx.db.get('friendAsks', askId);
    // A refused one only disappears from my list, as every other: that it was refused is not told here either.
    if (row?.personId === ctx.me.id && row.state === 'waiting') ctx.db.patch('friendAsks', row.id, { state: 'taken_back' });
    return { ok: true };
  },

  'friends.badge'(ctx) {
    const loud = myTalks(ctx).filter(({ unread, called, muted }) => unread > 0 && (!muted || called));
    return { talks: loud.length, called: loud.some(({ called }) => called), asks: asksToMe(ctx).length };
  },
  'friends.here': (ctx) => ({
    mine: hereNow(ctx, ctx.me.id, ctx.me.id),
    friends: friendsOf(ctx, ctx.me.id).flatMap((person) => {
      const here = eitherBlocks(ctx, ctx.me.id, person.id) ? null : hereNow(ctx, person.id, ctx.me.id);
      return here ? [{ ...here, person: personView(person) }] : [];
    }).sort((a, b) => (a.since < b.since ? 1 : -1)),
  }),
  'friends.endHere'(ctx) {
    endHere(ctx);
    return { ok: true };
  },
  'friends.comeOver'(ctx, { personId, arriveAt }) {
    if (!isIso(arriveAt)) return invalid('arriveAt', 'format');
    if (!areFriends(ctx, ctx.me.id, personId) || eitherBlocks(ctx, ctx.me.id, personId)) return notFound();
    const here = hereNow(ctx, personId, ctx.me.id);
    if (!here) return fail('expired', { at: null });
    const talk = talks['talks.openPair']?.(ctx, { personId }) ?? notFound();
    const message = talks['talks.send']?.(ctx, {
      talkId: talk.id, content: { type: 'eta', arriveAt: iso(ms(arriveAt)), ...(here.venue ? { venueId: here.venue.id } : {}) },
      ...(here.talkId === talk.id ? { replyTo: here.messageId } : {}),
    }) ?? notFound();
    return { talkId: talk.id, message };
  },
});
