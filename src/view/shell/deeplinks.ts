/**
 * From an address or a notification to a place in the app.
 *
 *   tapi://s/BR7K2XQM · https://tapi.app/s/BR7K2XQM · https://<wherever the site stands>/s/BR7K2XQM
 *
 * What the letters mean is decided by the data contract: v venue, w event, s stand, k coupon,
 * z friend, p room, d plan, t team, c crew. `r` is read as a room too.
 */
import { makeLink, parseLink, SITE, type AppLink, type Id, type LinkKind } from '../api/contract';
import { screenOn, type Nav } from './router';
import type { Place, Tab } from './routes';
import type { Worlds } from './world';

export interface Target {
  place: Place;
  /** In which tab, so the bottom bar shows where one is and back leads somewhere sensible. */
  tab: Tab;
  /** Business places are about one venue. */
  venueId?: Id;
}

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const ADDRESS = /^(?:tapi:\/\/|https?:\/\/[^/?#\s]+\/(?:[^?#\s]*\/)?)([a-z])\/([a-z0-9_-]{1,80})\/?(?:[?#].*)?$/i;

/**
 * Reads an address the system opened us with. Any host is fine here: the phone or the browser has
 * already decided that it is ours. For a scanned code use `parseLink`, which accepts only tapi.app.
 */
export function readAddress(url: string): { kind: LinkKind; code: string } | null {
  const [, letter, code] = ADDRESS.exec(url.trim()) ?? [];
  if (!letter || !code) return null;
  const path = letter.toLowerCase();
  return parseLink(`tapi://${path === 'r' ? 'p' : path}/${code}`);
}

/** `forStaff`: the person runs a venue, so a coupon is something to confirm, not to look at. */
export function targetOfLink({ kind, code }: { kind: LinkKind; code: string }, forStaff: boolean): Target {
  switch (kind) {
    case 'venue':
      return { place: { name: 'guest.venue', params: UUID.test(code) ? { venueId: code } : { slug: code } }, tab: 'guest.city' };
    case 'event':
      return { place: { name: 'guest.event', params: { eventId: code } }, tab: 'guest.city' };
    case 'stand':
      return { place: { name: 'guest.stamp', params: { code, via: 'link' } }, tab: 'guest.tap' };
    case 'claim':
      return forStaff
        ? { place: { name: 'biz.redeem', params: { code } }, tab: 'biz.redeem' }
        : { place: { name: 'guest.coupons', params: {} }, tab: 'guest.city' };
    case 'friend':
    case 'room':
      return { place: { name: 'guest.invite', params: { kind, code } }, tab: 'guest.crew' };
    case 'crew':
      return { place: { name: 'guest.talk-join', params: { code } }, tab: 'guest.crew' };
    case 'team':
      return { place: { name: 'guest.invite', params: { kind, code } }, tab: 'guest.city' };
    case 'plan':
      return { place: { name: 'guest.plan', params: { shareCode: code } }, tab: 'guest.city' };
  }
}

export function targetOfAppLink(link: AppLink): Target {
  switch (link.to) {
    case 'venue':
      return { place: { name: 'guest.venue', params: { venueId: link.venueId } }, tab: 'guest.city' };
    case 'event':
      return { place: { name: 'guest.event', params: { eventId: link.eventId } }, tab: 'guest.city' };
    case 'city':
      return { place: { name: 'guest.city', params: {} }, tab: 'guest.city' };
    case 'points':
      return { place: { name: 'guest.points', params: {} }, tab: 'guest.city' };
    case 'coupons':
      return { place: { name: 'guest.coupons', params: {} }, tab: 'guest.city' };
    case 'claim':
      return { place: { name: 'guest.claim', params: { claimId: link.claimId } }, tab: 'guest.city' };
    case 'booking':
      return { place: { name: 'guest.booking', params: { bookingId: link.bookingId } }, tab: 'guest.city' };
    case 'inbox':
      return { place: { name: 'guest.inbox', params: {} }, tab: 'guest.city' };
    case 'room':
      return { place: { name: 'guest.room', params: { roomId: link.roomId } }, tab: 'guest.crew' };
    case 'talk':
      return { place: { name: 'guest.talk', params: { talkId: link.talkId } }, tab: 'guest.crew' };
    case 'friends':
      // A group is a conversation: whoever is in it reads there who has just come.
      return { place: link.capsuleId ? { name: 'guest.capsule', params: { capsuleId: link.capsuleId } } : link.groupId ? { name: 'guest.talk', params: { talkId: link.groupId } } : { name: 'guest.crew', params: {} }, tab: 'guest.crew' };
    case 'biz_bookings':
      return { place: { name: 'biz.bookings', params: { date: link.date, bookingId: link.bookingId } }, tab: 'biz.bookings', venueId: link.venueId };
    case 'biz_today':
      return { place: { name: 'biz.today', params: {} }, tab: 'biz.today', venueId: link.venueId };
    case 'biz_venue':
      return { place: { name: 'biz.venue', params: {} }, tab: 'biz.venue', venueId: link.venueId };
    case 'letters':
      return { place: { name: 'guest.venue', params: { venueId: link.venueId, letters: true } }, tab: 'guest.city' };
    case 'biz_letters':
      return { place: { name: 'biz.letters', params: {} }, tab: 'biz.today', venueId: link.venueId };
    case 'biz_reviews':
      return { place: { name: 'biz.reviews', params: {} }, tab: 'biz.venue', venueId: link.venueId };
    case 'biz_team':
      return { place: { name: 'biz.team', params: {} }, tab: 'biz.venue', venueId: link.venueId };
    case 'biz_plan':
      return { place: { name: 'biz.plan', params: {} }, tab: 'biz.venue', venueId: link.venueId };
    case 'biz_stands':
      return { place: { name: 'biz.stands', params: {} }, tab: 'biz.venue', venueId: link.venueId };
    case 'biz_settings':
      return { place: { name: 'biz.settings', params: {} }, tab: 'biz.venue', venueId: link.venueId };
    case 'biz_results':
      return { place: { name: 'biz.results', params: {} }, tab: 'biz.venue', venueId: link.venueId };
    case 'admin_queue':
      return { place: { name: 'admin.queue', params: {} }, tab: 'admin.queue' };
  }
}

/** What each link has to carry. A notification comes from outside, so it is checked before use. */
const FIELDS: Record<AppLink['to'], readonly string[]> = {
  venue: ['venueId'],
  event: ['eventId'],
  points: [],
  coupons: [],
  city: [],
  booking: ['bookingId'],
  claim: ['claimId'],
  room: ['roomId'],
  talk: ['talkId'],
  friends: [],
  inbox: [],
  biz_bookings: ['venueId', 'date', 'bookingId'],
  biz_today: ['venueId'],
  letters: ['venueId'],
  biz_letters: ['venueId'],
  biz_reviews: ['venueId'],
  biz_team: ['venueId'],
  biz_plan: ['venueId'],
  biz_stands: ['venueId'],
  biz_results: ['venueId'],
  biz_settings: ['venueId'],
  biz_venue: ['venueId'],
  admin_queue: [],
};

/** `null` = not a link of this version of the app. */
export function readAppLink(value: unknown): AppLink | null {
  if (typeof value !== 'object' || value === null) return null;
  const link = value as Record<string, unknown>;
  if (typeof link.to !== 'string' || !Object.hasOwn(FIELDS, link.to)) return null;
  return FIELDS[link.to as AppLink['to']].every((field) => typeof link[field] === 'string' && link[field] !== '') ? (value as AppLink) : null;
}

/** The same shape as `Opened` of the bridge. */
export type OpenedBy = { from: 'link'; url: string } | { from: 'notification'; link: unknown };
/** `foreign`: nothing of ours. `dismissed`: closed the sign-in. `refused`: no access to that world. */
export type OpenResult = 'opened' | 'foreign' | 'dismissed' | 'refused';

export function targetOf(opened: OpenedBy, forStaff: boolean): Target | null {
  if (opened.from === 'link') {
    const link = readAddress(opened.url);
    return link && targetOfLink(link, forStaff);
  }
  const link = readAppLink(opened.link);
  return link && targetOfAppLink(link);
}

/**
 * Opens it. Works with a cold app as well: a place in the business or admin world waits until the session
 * is known, a guest's place opens at once. The caller says it when the result is not `opened`.
 */
export async function openTarget(worlds: Worlds, opened: OpenedBy, options: { animate?: false } = {}): Promise<OpenResult> {
  const coupon = opened.from === 'link' && readAddress(opened.url)?.kind === 'claim';
  // A coupon leads to two different places. Better to wait a moment than to guess.
  if (coupon) await worlds.known();
  const target = targetOf(opened, worlds.access('biz') === 'open');
  if (!target) return 'foreign';
  const { place, tab, venueId } = target;
  const result = await worlds.open(place, { tab, ...(venueId ? { venueId } : {}), ...options });
  return result === 'entered' ? 'opened' : result;
}

/**
 * The address of the screen on top that another person may open too, for the browser's address bar:
 * "/v/kawiarnia-pod-lipa". "" = nothing to share here.
 */
export function publicPath(nav: Nav): string {
  const { name, params } = screenOn(nav) as { name: string } & Place;
  const link =
    name === 'guest.venue' ? makeLink('venue', 'slug' in params ? params.slug : params.venueId)
    : name === 'guest.event' ? makeLink('event', params.eventId)
    : name === 'guest.plan' && 'shareCode' in params ? makeLink('plan', params.shareCode)
    : name === 'guest.invite' ? makeLink(params.kind, params.code)
    : '';
  return link.slice(SITE.length);
}
