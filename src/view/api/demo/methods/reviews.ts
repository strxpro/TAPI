import { LIMITS, QUEUE_DUE_HOURS, REPORT_REASONS, TERMS, TEXT } from '../../../config/business';
import type { ReportTarget, SocialTarget } from '../../contract';
import { firstName } from '../../talk';
import {
  Check, count, ensureBelow, fail, forUsers, newId, newest, notAllowed, notFound, page, type Ctx, type Handlers,
} from '../context';
import type { CapsuleThingRow, MemberRow, QueueRow } from '../schema';
import { DAY, HOUR, dateOf, iso, ms } from '../time';
import { cancelFutureBookings, erasePerson, onlyOwnerOf } from '../rules/account';
import { bookingView } from '../rules/bookings';
import { claimView } from '../rules/coupons';
import { bizPrefsOf, notifyAdmins, notifyTeam, prefsOf } from '../rules/notify';
import { flagOn, meView, memberOf, needFlag, visitsOf, isAsleep } from '../rules/people';
import { isAsked } from '../rules/friends';
import { lettersOf } from '../rules/letters';
import { seesThing } from '../rules/capsules';
import { asksIn, groupFor, isWaiting } from '../rules/groups';
import { seesMoment } from '../rules/moments';
import { memberId } from '../rules/rooms';
import { canSee, nameOf, placeOf } from '../rules/talks';
import { isVisibleEvent, maySee, refById, reviewView } from '../rules/venues';
import { shareRoom } from './friends';

/** Puts a matter in the admin's queue and tells the admins. */
export function enqueue(ctx: Ctx, kind: QueueRow['kind'], refId: string, about: string | null = null): QueueRow {
  const hours = QUEUE_DUE_HOURS[kind];
  notifyAdmins(ctx, kind);
  return ctx.db.put('queue', { id: newId(ctx), kind, at: ctx.at, dueAt: hours === null ? null : iso(ctx.now + hours * HOUR), refId, about, open: true, closedAt: null });
}

/** What I put into a capsule, in the words of the database. */
const keptOf = (content: CapsuleThingRow['content']): object => ({
  ...(content.type === 'voice' ? { file: content.voice.ref } : content.type === 'photo' ? { file: content.photo.ref } : {}),
  ...(content.type !== 'voice' && content.text !== null ? { text: content.text } : {}),
});

/** Does the reported thing exist for the person who reports it? */
function canReport(ctx: Ctx, target: ReportTarget | SocialTarget, id: string): boolean {
  const { db, me } = ctx;
  const seen = (venueId: string): boolean => {
    const venue = db.get('venues', venueId);
    return venue !== undefined && maySee(ctx, venue);
  };
  switch (target) {
    case 'venue': return seen(id);
    case 'offer': {
      const offer = db.get('offers', id);
      return offer !== undefined && offer.published && offer.removedAt === null && seen(offer.venueId);
    }
    case 'event': {
      const event = db.get('events', id);
      return event !== undefined && isVisibleEvent(ctx, event);
    }
    case 'story': {
      const story = db.get('stories', id);
      return story !== undefined && story.removedAt === null && seen(story.venueId);
    }
    case 'review': {
      const review = db.get('reviews', id);
      return review !== undefined && seen(review.venueId);
    }
    case 'room_message': {
      const row = db.get('roomMessages', id);
      const place = row && me ? placeOf(ctx, row.roomId, me.id) : null;
      return row !== undefined && place !== null && canSee(ctx, place.mine, row);
    }
    case 'room_photo': {
      const row = db.get('roomPhotos', id);
      return row !== undefined && me !== null && db.get('roomMembers', memberId(row.roomId, me.id)) !== undefined;
    }
    case 'moment': {
      const row = db.get('moments', id);
      return row !== undefined && me !== null && row.personId !== me.id && seesMoment(ctx, me.id, row);
    }
    case 'capsule_thing': {
      const row = db.get('capsuleThings', id);
      return row !== undefined && me !== null && row.personId !== me.id && seesThing(ctx, me.id, row);
    }
    case 'venue_letter': {
      const row = db.get('letters', id);
      const thread = row && !row.removed ? db.get('letterThreads', row.threadId) : undefined;
      if (!row || !thread || !me) return false;
      // Only the words of the other side.
      return row.from === 'venue' ? thread.personId === me.id : memberOf(ctx, thread.venueId, me.id) !== undefined;
    }
    case 'group':
      return me !== null && groupFor(ctx, id, me.id) !== null && !db.get('roomMembers', memberId(id, me.id))?.owner;
    case 'person':
      return me !== null && me.id !== id && db.get('people', id) !== undefined && (db.get('friends', `${me.id}:${id}`) !== undefined || shareRoom(ctx, me.id, id) || asksIn(ctx, me.id, id));
  }
}
const TARGETS: readonly (ReportTarget | SocialTarget)[] = ['venue', 'offer', 'event', 'story', 'review', 'room_message', 'room_photo', 'person', 'moment', 'capsule_thing', 'group', 'venue_letter'];

export const reviews: Handlers = {
  'reviews.list'(ctx, args) {
    const venue = ctx.db.get('venues', args.venueId);
    if (!venue || !maySee(ctx, venue)) return notFound();
    const rows = flagOn(ctx, 'reviews') ? [...ctx.db.by('reviews', 'venueId', venue.id)].sort(newest((row) => row.at)) : [];
    return page(rows, args, (row) => row.id, (row) => reviewView(ctx, row));
  },

  'reports.create'(ctx, { target, targetId, reason, message, email, claimId }) {
    const check = new Check();
    check.oneOf('target', target, TARGETS);
    check.oneOf('reason', reason, Object.keys(REPORT_REASONS));
    if (reason === 'take_down' && target !== 'venue') check.add('reason', 'unknown');
    const words = check.text('message', message, TEXT.report);
    const contact = ctx.me ? null : check.text('email', email, 200, { required: true }).toLowerCase();
    if (contact && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact)) check.add('email', 'format');
    if (claimId !== undefined) {
      const claim = ctx.db.get('claims', claimId);
      if (reason !== 'coupon_refused' || target !== 'venue' || !claim || claim.personId !== ctx.me?.id || claim.venueId !== targetId) check.add('claimId', 'unknown');
    }
    check.done();
    if (!canReport(ctx, target, targetId)) return notFound();
    const about = `${target}:${targetId}`;
    const same = ctx.db.by('reports', 'targetId', targetId).filter((row) => row.target === target);
    const open = ctx.db.by('queue', 'about', about).find((row) => row.open);
    // Saying the same twice does not make two people.
    if (open && same.some((row) => row.at >= open.at && (ctx.me ? row.personId === ctx.me.id : row.email === contact))) return { ok: true };
    const who = ctx.me?.id ?? 'nobody';
    ensureBelow(ctx, who, 'report', DAY, 'reports', LIMITS.reportsPerDay);
    count(ctx, who, 'report');
    const row = ctx.db.put('reports', { id: newId(ctx), target, targetId, reason, message: words, personId: ctx.me?.id ?? null, email: contact, claimId: claimId ?? null, at: ctx.at });
    if (!open) enqueue(ctx, 'report', row.id, about);
    return { ok: true };
  },

  ...forUsers({
    'reviews.save'(ctx, { venueId, stars, text }) {
      needFlag(ctx, 'reviews');
      const venue = ctx.db.get('venues', venueId);
      if (!venue || !maySee(ctx, venue)) return notFound();
      if (memberOf(ctx, venue.id, ctx.me.id)) return notAllowed('own_venue');
      const last = visitsOf(ctx, ctx.me.id).filter((tap) => tap.venueId === venue.id).at(-1);
      if (!last) return notAllowed('needs_tap');
      const check = new Check();
      check.int('stars', stars, 1, 5);
      const words = check.text('text', text, TEXT.review, { required: true, min: TEXT.reviewMin });
      check.done();
      const old = ctx.db.by('reviews', 'venueId', venue.id).find((row) => row.personId === ctx.me.id);
      if (old && old.stars === stars && old.text === words) return reviewView(ctx, old);
      const row = ctx.db.put('reviews', {
        id: old?.id ?? newId(ctx), venueId: venue.id, personId: ctx.me.id, stars, text: words, visitedOn: dateOf(ms(last.at), venue.timezone), at: ctx.at, reply: old?.reply ?? null,
      });
      if (!old) notifyTeam(ctx, venue, { kind: 'biz_review_new', link: { to: 'biz_reviews', venueId: venue.id }, vars: { stars, text: words } });
      return reviewView(ctx, row);
    },
    'reviews.remove'(ctx, { reviewId }) {
      if (ctx.db.get('reviews', reviewId)?.personId === ctx.me.id) ctx.db.remove('reviews', reviewId);
      return { ok: true };
    },

    'account.export'(ctx) {
      ensureBelow(ctx, ctx.me.id, 'export', DAY, 'exports', LIMITS.exportsPerDay);
      count(ctx, ctx.me.id, 'export');
      const { db, me } = ctx;
      const name = (venueId: string | null): string | null => (venueId === null ? null : (refById(ctx, venueId)?.name ?? null));
      const talk = (roomId: string): string | null => {
        const place = placeOf(ctx, roomId, me.id);
        // My copy leaves the app: of the other person only the first name goes with it.
        return place && (place.kind === 'pair' ? firstName(nameOf(place)) : nameOf(place));
      };
      const strip = <T extends { personId: string | null }>({ personId: _mine, ...row }: T): Omit<T, 'personId'> => row;
      const papersOf = (row: MemberRow): object => {
        const venue = row.role === 'owner' && row.access === 'active' ? db.get('venues', row.venueId) : undefined;
        return venue ? { email: venue.email ?? null, nip: venue.nip ?? null, invoice: venue.invoice ?? null, averageBillGrosze: venue.averageBillGrosze ?? null } : {};
      };
      return {
        generatedAt: ctx.at,
        data: {
          profile: { ...meView(me, TERMS.guest), termsVersion: me.terms, notifications: prefsOf(me), followsSeenAt: me.followsSeenAt ?? null },
          taps: db.by('taps', 'personId', me.id).map((row) => ({ at: row.at, venue: name(row.venueId), points: row.earned })),
          points: db.by('ledger', 'personId', me.id).map((row) => ({ at: row.at, points: row.points, reason: row.reason, venue: name(row.venueId), note: row.note })),
          surprises: [...db.by('daily', 'personId', me.id)].sort((a, b) => (a.date < b.date ? -1 : 1)).map(({ date, kind, points }) => ({ date, kind, points })),
          coupons: db.by('claims', 'personId', me.id).map((row) => ({ ...claimView(ctx, row), token: undefined, code: undefined, venue: name(row.venueId) })),
          bookings: db.by('bookings', 'personId', me.id).map((row) => ({ ...bookingView(ctx, row), venue: name(row.venueId) })),
          saved: db.by('saves', 'personId', me.id).map((row) => ({ type: row.type, at: row.at, name: row.type === 'venue' ? name(row.thingId) : (db.get('events', row.thingId)?.title.pl ?? null), ...(row.type === 'event' ? { remind: row.remind !== false, goingSince: row.goingAt ?? null } : {}) })),
          followed: db.by('follows', 'personId', me.id).map((row) => ({ venue: name(row.venueId), since: row.at, notifySince: row.notifyAt })),
          plans: db.by('plans', 'personId', me.id).map(strip),
          reviews: db.by('reviews', 'personId', me.id).map((row) => ({ ...strip(row), venue: name(row.venueId) })),
          venueMessages: db.by('letterThreads', 'personId', me.id).map((row) => ({ venue: name(row.venueId), closed: row.closed, letters: lettersOf(ctx, row.id).map(({ from, text, at }) => ({ from, text, at })) })),
          friends: db.by('friends', 'personId', me.id).map((row) => ({ name: db.get('people', row.friendId)?.name ?? null, since: row.since })),
          friendRequests: db.by('friendAsks', 'personId', me.id).filter(isAsked).map((row) => ({ to: firstName(db.get('people', row.toId)?.name ?? ''), at: row.at })),
          oldHandles: db.by('handles', 'personId', me.id).map(({ id, until }) => ({ handle: id, heldUntil: until })),
          collections: db.by('collections', 'personId', me.id).map((row) => ({ name: row.name, venues: row.venueIds.map(name), updatedAt: row.updatedAt })),
          wishes: db.by('wishes', 'personId', me.id).map(({ kind, value, at }) => ({ kind, value, at })),
          blocked: db.by('blocks', 'personId', me.id).map((row) => ({ name: db.get('people', row.blockedId)?.name ?? null, at: row.at })),
          rooms: db.by('roomMembers', 'personId', me.id).map((row) => ({ room: talk(row.roomId), joinedAt: row.joinedAt, owner: row.owner })),
          messages: db.by('roomMessages', 'personId', me.id).map(({ at, roomId, content }) => ({ at, room: talk(roomId), content: content.type === 'poll' ? { ...content, votes: undefined } : content })),
          reactions: db.all('roomMessages').flatMap(({ roomId, reactions }) =>
            (reactions ?? []).filter(({ personId }) => personId === me.id).map(({ key }) => ({ room: talk(roomId), key }))),
          pollVotes: db.all('roomMessages').flatMap(({ roomId, content }) => (content.type !== 'poll' ? [] : content.votes
            .filter(({ personId }) => personId === me.id)
            .flatMap(({ optionIds }) => content.options.filter(({ id }) => optionIds.includes(id)).map(({ id: _id, ...option }) => ({ room: talk(roomId), option }))))),
          stories: db.by('moments', 'personId', me.id).filter(({ removedAt }) => removedAt === null).map((row) => ({
            at: row.at, until: row.until, venue: name(row.venueId), text: row.text, colour: row.theme, photo: row.photo?.ref ?? null,
            hiddenFrom: row.hiddenFrom.map((id) => firstName(db.get('people', id)?.name ?? '')),
          })),
          storyReactions: db.by('momentSeen', 'personId', me.id).filter(({ at }) => at <= ctx.at).map(({ at, reaction }) => ({ seenAt: at, reaction })),
          storiesHiddenFrom: db.by('momentHidden', 'personId', me.id).map(({ hiddenId }) => firstName(db.get('people', hiddenId)?.name ?? '')),
          // Before the opening not even its author gets back what is inside: here stands only that it is there.
          capsules: db.by('capsulePeople', 'personId', me.id).flatMap(({ capsuleId, joinedAt }) => {
            const row = db.get('capsules', capsuleId);
            return row ? [{
              name: row.name, joinedAt, venue: name(row.venueId), opensOn: row.opensOn, opensOnReturn: row.onReturn, sealedAt: row.sealedAt, openedAt: row.openedAt,
              mine: db.by('capsuleThings', 'capsuleId', capsuleId).filter(({ personId }) => personId === me.id).map(({ at, content }) => ({ at, type: content.type, content: row.openedAt === null ? null : keptOf(content) })),
            }] : [];
          }),
          groupRequests: db.by('groupAsks', 'personId', me.id).filter(isWaiting).map((row) => ({ group: db.get('talks', row.groupId)?.name ?? null, text: row.text, at: row.at })),
          photos: db.by('roomPhotos', 'personId', me.id).map((row) => ({ at: row.at, room: db.get('rooms', row.roomId)?.name ?? null })),
          venues: db.by('members', 'personId', me.id).map((row) => ({
            venue: name(row.venueId), role: row.role, access: row.access, since: row.since, notifications: bizPrefsOf(row), ...papersOf(row),
          })),
          // The address is only written down by somebody without an account.
          reports: db.by('reports', 'personId', me.id).map(strip).map(({ email: _none, ...row }) => row),
          inbox: db.by('notifications', 'personId', me.id).map(({ at, title, body, read }) => ({ at, title, body, read })),
        },
      };
    },
    'account.delete'(ctx, { confirm, when = 'now' }) {
      const check = new Check();
      check.oneOf('confirm', confirm, [true]);
      check.oneOf('when', when, ['now', 'later']);
      check.done();
      // Waiting by choice can be cut short; waiting because of a venue cannot.
      if (ctx.me.deletion && (when === 'later' || !isAsleep(ctx.me))) return { status: 'scheduled', dueAt: ctx.me.deletion.dueAt };
      if (ctx.me.isAdmin && !ctx.db.all('people').some((person) => person.isAdmin && person.id !== ctx.me.id && !person.blocked)) return fail('conflict', { reason: 'last_one', id: null });
      const dueAt = iso(ctx.now + LIMITS.deletionDays * DAY);
      if (!onlyOwnerOf(ctx, ctx.me.id).length) {
        if (when === 'now') {
          erasePerson(ctx, ctx.me);
          return { status: 'deleted' };
        }
        // Nobody should wait with a table for somebody who has said goodbye.
        cancelFutureBookings(ctx, ctx.me.id);
        for (const row of ctx.db.by('push', 'personId', ctx.me.id)) ctx.db.remove('push', row.id);
        ctx.db.patch('people', ctx.me.id, { deletion: { requestedAt: ctx.at, dueAt, why: 'chosen' } });
        return { status: 'scheduled', dueAt };
      }
      ctx.db.patch('people', ctx.me.id, { deletion: { requestedAt: ctx.at, dueAt, why: 'venue' } });
      enqueue(ctx, 'account_deletion', ctx.me.id);
      return { status: 'scheduled', dueAt };
    },
    'account.keep'(ctx) {
      if (!ctx.me.deletion) return meView(ctx.me, TERMS.guest);
      if (isAsleep(ctx.me)) return meView(ctx.db.patch('people', ctx.me.id, { deletion: null }), TERMS.guest);
      const matter = ctx.db.by('queue', 'refId', ctx.me.id).find((row) => row.kind === 'account_deletion' && row.open);
      // The admin has already said yes: the seconds that are left belong to the admin.
      if (!matter) return fail('conflict', { reason: 'too_late', id: null });
      ctx.db.patch('queue', matter.id, { open: false, closedAt: ctx.at });
      return meView(ctx.db.patch('people', ctx.me.id, { deletion: null }), TERMS.guest);
    },
  }),
};
