/** Everything a friend lets me see, on one page, and who sits where right now. */
import type { FriendPage, VenueWithFriends } from '../../contract';
import { TALK } from '../../../config/business';
import { Check, forUsers, notFound, type Handlers } from '../context';
import { dateOf, instant, iso, ms } from '../time';
import { capsulesOf } from '../rules/capsules';
import { areFriends, eitherBlocks, friendsOf, pairOf } from '../rules/friends';
import { ringOf } from '../rules/moments';
import { earnedBy, flagOn, levelFor, needFlag, personView, visitsOf } from '../rules/people';
import { crewsOf, memberId, membersOf } from '../rules/rooms';
import { refById } from '../rules/venues';
import { checkTown } from '../towns';
import { hereNow, peopleHere } from './circle';

const monthStart = (now: number): string => iso(instant(`${dateOf(now).slice(0, 7)}-01`, '00:00'));

export const pages: Handlers = forUsers({
  'friends.page'(ctx, { personId }): FriendPage {
    needFlag(ctx, 'friends');
    const { db, me } = ctx;
    const mine = personId === me.id;
    const person = db.get('people', personId);
    if (!person || (!mine && (!areFriends(ctx, me.id, person.id) || eitherBlocks(ctx, me.id, person.id)))) return notFound();
    const visits = visitsOf(ctx, person.id);
    const last = person.privacy.friendsSeeVisits ? visits.at(-1) : undefined;
    const lastVenue = last ? refById(ctx, last.venueId) : null;
    const since = monthStart(ctx.now);
    const runners = [me, ...friendsOf(ctx, me.id).filter(({ privacy }) => privacy.inFriendsRanking)];
    const points = earnedBy(ctx, person.id, since);
    const here = hereNow(ctx, person.id, me.id);
    return {
      person: personView(person), me: mine, since: mine ? person.createdAt : (db.get('friends', `${me.id}:${person.id}`)?.since ?? person.createdAt), handle: person.handle ?? null, about: person.about ?? null,
      level: levelFor(earnedBy(ctx, person.id)).level,
      places: person.privacy.friendsSeePlaces === false ? null : new Set(visits.map(({ venueId }) => venueId)).size,
      ranking: person.privacy.inFriendsRanking ? { place: 1 + runners.filter((one) => earnedBy(ctx, one.id, since) > points).length, of: runners.length, points } : null,
      here: here?.venue ? here : null,
      lastVisit: last && lastVenue ? { venue: lastVenue, date: dateOf(ms(last.at)) } : null,
      moments: ringOf(ctx, me.id, person.id)?.moments ?? [],
      // What the two of us share; on my own page there is no other one.
      crews: mine || !crewsOf(ctx, person.id) || !flagOn(ctx, 'rooms') ? [] : db.by('roomMembers', 'personId', me.id).flatMap(({ roomId }) => {
        const head = db.get('talks', roomId);
        if (head?.kind !== 'crew' || !db.get('roomMembers', memberId(roomId, person.id))) return [];
        return [{ id: head.id, name: head.name, sign: head.picture ? null : head.sign, theme: head.theme ?? TALK.firstTheme.crew, picture: head.picture, members: membersOf(ctx, roomId).length }];
      }).sort((a, b) => a.name.localeCompare(b.name, 'pl')),
      capsules: mine ? [] : capsulesOf(ctx, me.id).filter(({ people }) => people.some((one) => one.person.id === person.id)),
      talkId: mine ? null : (db.by('talks', 'pair', pairOf(me.id, person.id))[0]?.id ?? null),
    };
  },

  'friends.map'(ctx, { town: townId }): VenueWithFriends[] {
    const check = new Check();
    const town = checkTown(check, townId);
    check.done();
    const pins = new Map<string, VenueWithFriends>();
    // The newest first, so whoever came last stands first on the pin.
    for (const { venue, lat, lng, person, since, until, talkId, messageId } of peopleHere(ctx, town)) {
      if (!venue) continue;
      const pin = pins.get(venue.id) ?? { venue, lat, lng, people: [] };
      pin.people.push({ person, since, until, talkId, messageId });
      pins.set(venue.id, pin);
    }
    return [...pins.values()];
  },
});
