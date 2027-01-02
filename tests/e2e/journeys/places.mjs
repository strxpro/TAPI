/**
 * Every screen and every sheet of the app, read from the types the router keeps, and what each needs to open in the
 * demo. A new one is found by itself; when it needs parameters, `paramsOf()` below has to know them.
 */
import { globSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ask, DAY } from './lib.mjs';

const VIEW = resolve(dirname(fileURLToPath(import.meta.url)), '../../../src/view');
const FILES = globSync(['shell/{routes,sheets}.ts', '{guest,biz,admin}/*/index.tsx'], { cwd: VIEW }).sort();

/** The names listed in every `interface <name>`, with the type that stands behind each. */
function listed(name) {
  const all = {};
  for (const file of FILES) {
    const text = readFileSync(join(VIEW, file), 'utf8').replace(/\/\*[\s\S]*?\*\/|(?<=\s)\/\/.*$/gm, '');
    for (let from = text.indexOf(`interface ${name} {`); from >= 0; from = text.indexOf(`interface ${name} {`, from + 1)) {
      let depth = 0;
      let entry = '';
      for (const letter of text.slice(text.indexOf('{', from))) {
        if ('{[('.includes(letter)) depth++;
        if ('}])'.includes(letter)) depth--;
        if (!depth) break;
        if (depth === 1 && letter === ';') {
          const [, key, type] = /^\s*'?([\w.-]+)'?:\s*([\s\S]+)$/.exec(entry) ?? [];
          if (key) all[key] = type.replace(/\s+/g, ' ');
          entry = '';
        } else if (depth > 1 || letter !== '{') entry += letter;
      }
    }
  }
  return all;
}
export const ROUTES = listed('RouteParams');
export const SHEETS = listed('SheetMap');
export const WORLDS = ['guest', 'biz', 'admin'];
/** For somebody signed in there is nothing to do here: these two answer and close by themselves. */
export const DOORS = ['sign-in', 'terms'];

/** A sheet that reads what the screen under it has already asked for. */
export const OVER = { 'talk-who': 'guest.talk' };

/** Every parameter in the type is optional. */
export const free = (type) => !/\w: /.test(type.replace(/^\{ params: ([\s\S]*); result: .*$/, '$1').replace(/\w+\?: [^;}]+/g, ''));

/** Things that exist in the demo, asked for the way the screens ask. */
export async function real(h) {
  const get = async (method, args, pick) => {
    const done = await ask(h, method, args);
    if (!done.ok) throw new Error(`${method}: ${done.code} ${JSON.stringify(done.details)}`);
    const value = pick(Array.isArray(done.value) ? done.value : (done.value.items ?? done.value));
    if (value === undefined) throw new Error(`${method}: w pokazie nie ma czego otworzyć`);
    return value;
  };
  const venueId = 'v-zorzyk';
  const offer = await get('coupons.list', { claimable: true }, ([one]) => one);
  const { members, invites } = await get('biz.team.list', { venueId }, (one) => one);
  const { stands } = await get('biz.stands.list', { venueId }, (one) => one);
  const { bookings } = await get('biz.bookings.list', { venueId, date: DAY }, (one) => one);
  const venue = await get('venues.get', { venueId }, (one) => one);
  const talkId = await get('talks.list', {}, ([one]) => one.id);
  return {
    venueId,
    offer: { offerId: offer.id, venueId: offer.venue.id },
    claimId: await get('coupons.claim', { offerId: offer.id }, ({ id }) => id),
    eventId: await get('events.list', {}, ([one]) => one.id),
    bookingId: await get('bookings.mine', { when: 'past' }, ([one]) => one.id),
    planId: await get('plans.mine', {}, ([one]) => one.id),
    roomId: await get('rooms.mine', {}, ([one]) => one.id),
    friend: await get('friends.list', {}, ([one]) => one),
    talkId,
    messageId: await get('talks.messages', { talkId }, ([one]) => one.id),
    capsuleId: await get('capsules.list', {}, ([one]) => one?.id ?? null),
    person: await get('admin.people.list', {}, ([one]) => one),
    storyVenueId: await get('stories.list', {}, ([one]) => one.venue.id),
    bizStoryId: await get('biz.stories.list', { venueId }, ([one]) => one?.id ?? null),
    matterId: await get('admin.queue.list', {}, ([one]) => one.id),
    broadcastId: await get('admin.broadcast.list', {}, ([one]) => one?.id ?? null),
    orderId: await get('admin.stands.list', {}, ([one]) => one?.id ?? null),
    photoId: await get('biz.venue.get', { venueId }, ({ photos }) => photos[0].id),
    way: { lat: venue.lat, lng: venue.lng, name: venue.name },
    members,
    invites,
    stands,
    bookings,
  };
}

/** `null` = the demo has no such thing today, so there is nothing to open. */
export const paramsOf = (it) => ({
  'guest.venue': { venueId: it.venueId },
  'guest.menu': { venueId: it.venueId },
  'guest.reviews': { venueId: it.venueId },
  'guest.photos': { venueId: it.venueId },
  'guest.event': { eventId: it.eventId },
  'guest.stories': { venueId: it.storyVenueId },
  'guest.stamp': { code: 'BR7K2XQM', via: 'typed' },
  'guest.claim': { claimId: it.claimId },
  'guest.booking': { bookingId: it.bookingId },
  'guest.plan': { planId: it.planId },
  'guest.room': { roomId: it.roomId },
  'guest.invite': { kind: 'friend', code: 'NIEZNANY' },
  'guest.friend': { personId: it.friend?.id },
  'guest.moment': { personId: it.friend?.id },
  'guest.moments-here': { venueId: it.venueId, personId: it.friend?.id },
  'guest.talk': { talkId: it.talkId },
  'guest.talk-about': { talkId: it.talkId },
  'guest.talk-photos': { talkId: it.talkId },
  'guest.talk-join': { code: 'NIEZNANY' },
  'guest.capsule': it.capsuleId ? { capsuleId: it.capsuleId } : null,
  // Only from another screen, with what was drawn there.
  'guest.draft': null,
  'guest.guide': { ...it.way, mode: 'walk', venueId: it.venueId },
  'admin.venue': { venueId: it.venueId },
  'admin.venue-suspend': { venueId: it.venueId },
  'admin.person': { personId: it.person?.id },
  'admin.business-venues': { which: 'paying' },
  'sign-in': { reason: 'points' },
  terms: { reason: 'points' },
  offer: it.offer,
  book: { venueId: it.venueId },
  report: { target: 'venue', targetId: it.venueId },
  legal: { doc: 'privacy', section: 'rozmowy' },
  where: { off: false },
  'map-filters': null,
  way: { ...it.way, distanceM: 420 },
  'venue-more': { venueId: it.venueId },
  'venue-invite': { venueId: it.venueId },
  letter: { venueId: it.venueId },
  google: null,
  'report-social': { target: 'group', targetId: it.talkId },
  'moment-views': null,
  'moment-more': null,
  'moment-hide': { personIds: [] },
  'capsule-more': it.capsuleId ? { capsuleId: it.capsuleId } : null,
  'crew-invite': { kind: 'friend' },
  'crew-person': { personId: it.friend?.id },
  'crew-open': { talkId: it.talkId },
  'talk-to': null,
  'talk-add': { talkId: it.talkId },
  'talk-who': { talkId: it.talkId, messageId: it.messageId },
  'talk-search': { talkId: it.talkId },
  'talk-people': { talkId: it.talkId },
  'plan-stop': null,
  'plan-add': null,
  'plan-share': { planId: it.planId },
  'plan-name': { planId: it.planId },
  'biz-story': it.bizStoryId ? { storyId: it.bizStoryId } : null,
  'biz-booking': it.bookings?.[0] ? { bookingId: it.bookings[0].id, date: DAY } : null,
  'biz-booking-new': { date: DAY },
  'biz-reason': { what: 'decline' },
  'plan-request': { plan: 'vip', period: 'month' },
  'biz-help': { screen: 'biz.today' },
  'stand-order': { color: 'black' },
  'stand-code': it.stands?.[0] ? { standId: it.stands[0].id } : null,
  'photo-look': { photoId: it.photoId },
  'biz-offer-look': null,
  'start-back': { first: true },
  'recommend-pick': { venueId: it.venueId, except: [] },
  'biz-member': it.members?.[0] ? { memberId: it.members[0].id } : null,
  'biz-invite': it.invites?.[0] ? { inviteId: it.invites[0].id } : null,
  'send-text': { title: { pl: 'Kot' }, body: { pl: 'Kot śpi' } },
  'send-who': null,
  'send-when': { at: null },
  'send-where': { link: { to: 'city' }, name: 'Miasto' },
  'send-one': it.broadcastId ? { broadcastId: it.broadcastId } : null,
  'stand-one': it.orderId ? { orderId: it.orderId } : null,
  'city-pin': { at: null },
  'admin-plan': { venueId: it.venueId },
  'person-reveal': { personId: it.person?.id, name: it.person?.name },
  'person-points': { personId: it.person?.id, name: it.person?.name, balance: 100 },
  'person-block': { personId: it.person?.id, name: it.person?.name },
  'person-role': { personId: it.person?.id, name: it.person?.name, isAdmin: false },
  'admin-matter': { itemId: it.matterId },
  'admin-words': { title: 'Kot', send: 'Wyślij' },
  // Nobody sent this one: the sheet has to stand, and say that it cannot be played.
  'admin-film': { film: { ref: 'film/story/nie-ma.mp4', seconds: 5, width: 720, height: 1280, sound: true }, photo: null },
});
/** Which world a sheet belongs to: the shell's own fit everywhere. */
export const worldOf = (() => {
  const homes = {};
  for (const file of FILES) {
    const text = readFileSync(join(VIEW, file), 'utf8');
    const world = file.split('/')[0];
    for (const name of Object.keys(SHEETS)) if (WORLDS.includes(world) && new RegExp(`^\\s+(sheets: \\{ )?.*'?${name}'?: \\(\\) => import`, 'm').test(text)) homes[name] = world;
  }
  return (name) => homes[name] ?? null;
})();
