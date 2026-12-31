/** Messages to guests, the business in numbers, stands to send, events and places of the city, switches and the log. */
import type { AdminBusiness, Audience, Broadcast, FlagKey, InterestId, Locale, Mood, Spot, StandOrderStatus, BroadcastTopic } from '../../contract';
import { HEARD_FROM, INTERESTS, GOAL, LIMITS, MOODS, RENEWAL, SPOT_KINDS, TEXT } from '../../../config/business';
import {
  Check, fail, forUsers, newId, newest, notAllowed, notFound, overLimit, page, plain, uniq, type Ctx, type Handlers,
} from '../context';
import type { BroadcastRow, PersonRow, SpotRow, VenueRow } from '../schema';
import { DAY, addDays, dateOf, instant, isIso, iso, ms, toLocal, workDayOf } from '../time';
import { notify } from '../rules/notify';
import { FLAGS, flagOn, isAsleep } from '../rules/people';
import { eventDetail, isPublic, isVisibleEvent, planOf, venueRef } from '../rules/venues';
import { townHere } from '../towns';
import { adminOrder, moveOrder, orderTarget, postNow } from './admin.shared';
import { auditView, isQuiet } from './admin.venues';
import { cancelEvent, saveEvent, sortEvents } from './biz.events';
import { audit, checkLink, checkWeekOverlaps, founderPlaces, lastTapOf, newPhoto, refuseAlcohol } from './biz.shared';
import { enqueue } from './reviews';
import { checkPin, checkWeek } from './venues';

/* ─── messages to guests ─── */

const LOCALES: readonly Locale[] = ['pl', 'en', 'it'];

function checkAudience(ctx: Ctx, check: Check, audience: Audience | undefined): Audience {
  const clean: Audience = {};
  const { locales, interests, visitedVenueId, quietDays } = audience ?? {};
  if (locales?.length) {
    if (locales.some((one) => !LOCALES.includes(one))) check.add('audience.locales', 'unknown');
    clean.locales = uniq(locales);
  }
  if (interests?.length) {
    if (interests.some((one) => !(one in INTERESTS))) check.add('audience.interests', 'unknown');
    clean.interests = uniq<InterestId>(interests);
  }
  if (visitedVenueId) {
    if (!ctx.db.get('venues', visitedVenueId)) check.add('audience.visitedVenueId', 'unknown');
    clean.visitedVenueId = visitedVenueId;
  }
  if (quietDays !== undefined) clean.quietDays = check.int('audience.quietDays', quietDays, 1, 365);
  return clean;
}

/** Nobody without the consent is ever counted, not even as a number. */
function reached(ctx: Ctx, { locales, interests, visitedVenueId, quietDays }: Audience, topic: BroadcastTopic): PersonRow[] {
  return ctx.db.all('people').filter((person) => {
    if (!(topic === 'news' ? person.notify.news : person.offersConsent) || person.blocked || person.terms === null || isAsleep(person)) return false;
    if (locales && !locales.includes(person.locale)) return false;
    if (interests && !interests.some((one) => person.interests.includes(one))) return false;
    const taps = ctx.db.by('taps', 'personId', person.id).filter(({ test }) => !test);
    if (visitedVenueId && !taps.some(({ venueId }) => venueId === visitedVenueId)) return false;
    return quietDays === undefined || !taps.some(({ at }) => ms(at) > ctx.now - quietDays * DAY);
  });
}
const withPhone = (ctx: Ctx, people: readonly PersonRow[]): number => people.filter(({ id }) => ctx.db.by('push', 'personId', id).length > 0).length;

const TOPICS: readonly BroadcastTopic[] = ['offers', 'news'];

/** Never between 21:00 and 9:00: it waits for the morning. */
export function outOfQuiet(at: number): number {
  const { date, time } = toLocal(at);
  if (time >= LIMITS.quietFrom) return instant(addDays(date, 1), LIMITS.quietTo);
  return time < LIMITS.quietTo ? instant(date, LIMITS.quietTo) : at;
}

function deliver(ctx: Ctx, row: BroadcastRow): BroadcastRow {
  const topic = row.topic ?? 'offers';
  const people = reached(ctx, row.audience, topic);
  for (const person of people) {
    const sent = notify(ctx, {
      to: person.id, kind: topic === 'news' ? 'news' : 'broadcast', link: row.link,
      vars: (locale) => ({ title: row.title[locale] || row.title.pl, body: row.body[locale] || row.body.pl }), at: row.sendAt,
    });
    if (sent) ctx.db.patch('notifications', sent.id, { broadcastId: row.id });
  }
  return ctx.db.patch('broadcasts', row.id, { status: 'sent', people: people.length, pushes: withPhone(ctx, people) });
}
export function sendDue(ctx: Ctx): void {
  for (const row of ctx.db.by('broadcasts', 'status', 'scheduled')) if (row.sendAt <= ctx.at) deliver(ctx, row);
}

const broadcastView = (ctx: Ctx, row: BroadcastRow): Broadcast => ({
  id: row.id, title: row.title, body: row.body, link: row.link, audience: row.audience, status: row.status, sendAt: row.sendAt, people: row.people, pushes: row.pushes, topic: row.topic ?? 'offers',
  opened: ctx.db.by('notifications', 'broadcastId', row.id).filter(({ read }) => read).length,
});

/* ─── the business ─── */

const pays = (ctx: Ctx, venue: VenueRow): boolean => planOf(ctx, venue) !== 'base' && venue.planBy === 'paid';

/** Counted from the history of plans, not from what somebody once wrote down. */
function months(ctx: Ctx): AdminBusiness['months'] {
  const spans = ctx.db.all('planSpans').filter(({ by }) => by === 'paid');
  const at = (moment: string) => {
    const now = spans.filter(({ from, until, endedAt }) => from <= moment && until > moment && (endedAt === null || endedAt > moment));
    return { venues: new Set(now.map(({ venueId }) => venueId)), mrrGrosze: now.reduce((sum, { monthGrosze }) => sum + monthGrosze, 0) };
  };
  const [year = 0, month = 1] = dateOf(ctx.now).split('-').map(Number);
  const first = (back: number) => new Date(Date.UTC(year, month - 1 - back, 1)).toISOString().slice(0, 10);
  /** The last moment of a month; of this one: now. */
  const end = (back: number) => (back === 0 ? ctx.at : iso(instant(first(back - 1), '00:00') - 1));
  return Array.from({ length: 12 }, (_, i) => 11 - i).map((back) => {
    const now = at(end(back));
    const before = at(end(back + 1));
    return {
      month: first(back).slice(0, 7), mrrGrosze: now.mrrGrosze, paying: now.venues.size,
      joined: [...now.venues].filter((id) => !before.venues.has(id)).length, left: [...before.venues].filter((id) => !now.venues.has(id)).length,
    };
  });
}

function business(ctx: Ctx): AdminBusiness {
  const { db } = ctx;
  const venues = db.all('venues').filter(({ removedAt }) => removedAt === null);
  const paying = venues.filter((venue) => pays(ctx, venue));
  const plans = venues.map((venue) => planOf(ctx, venue));
  const trials = venues.filter((venue) => planOf(ctx, venue) !== 'base' && venue.planBy === 'trial');
  const goal = db.get('goal', 'goal');
  const month = iso(ctx.now - 30 * DAY);
  const people = db.all('people');
  const taps = db.all('taps').filter(({ test }) => !test);
  const placesOf = new Map<string, Set<string>>();
  for (const { personId, venueId, at } of taps) {
    if (personId === null || at <= month) continue;
    placesOf.set(personId, (placesOf.get(personId) ?? new Set()).add(venueId));
  }
  const today = workDayOf(ctx.now);
  const since = (days: number) => iso(instant(addDays(today, -days), '05:00'));
  const claims = db.all('claims');
  const orders = db.all('standOrders');
  const count = (status: StandOrderStatus) => orders.filter((order) => order.status === status).length;
  return {
    mrrGrosze: paying.reduce((sum, { monthGrosze }) => sum + monthGrosze, 0),
    goal: { mrrGrosze: goal?.mrrGrosze ?? GOAL.mrrGrosze, payingVenues: goal?.payingVenues ?? GOAL.payingVenues },
    venues: {
      public: venues.filter(isPublic).length, paying: paying.length, trial: trials.length, free: venues.filter((venue) => isPublic(venue) && planOf(ctx, venue) === 'base').length,
      pro: plans.filter((plan) => plan === 'pro').length, vip: plans.filter((plan) => plan === 'vip').length, founderPlaces: founderPlaces(ctx),
    },
    trials: trials
      .map((venue) => ({ ...venueRef(venue), until: venue.planUntil ?? ctx.at, taps30: taps.filter(({ venueId, at }) => venueId === venue.id && at > month).length, phone: venue.phone }))
      .sort((a, b) => (a.until < b.until ? -1 : 1)),
    quietVenues: venues.filter((venue) => isQuiet(ctx, venue))
      .map((venue) => ({ ...venueRef(venue), lastTapAt: lastTapOf(ctx, venue.id), phone: venue.phone }))
      .sort((a, b) => ((a.lastTapAt ?? '') < (b.lastTapAt ?? '') ? -1 : 1)),
    renewals: paying
      .flatMap((venue) => (venue.planUntil !== null && ms(venue.planUntil) <= ctx.now + RENEWAL.adminDaysBefore * DAY ? [{ venue: venueRef(venue), plan: planOf(ctx, venue), until: venue.planUntil, renew: venue.renew !== false }] : []))
      .sort((a, b) => (a.until < b.until ? -1 : 1)),
    months: months(ctx),
    guests: {
      // Sample guests of the history have no account row, but they are guests all the same.
      total: new Set([...people.map(({ id }) => id), ...taps.flatMap(({ personId }) => personId ?? [])]).size,
      active30: placesOf.size, twoPlaces30: [...placesOf.values()].filter(({ size }) => size > 1).length, offersConsent: people.filter(({ offersConsent }) => offersConsent).length,
    },
    heardFrom: HEARD_FROM.map((from) => ({ from, people: people.filter((person) => person.heardFrom === from).length })).filter((one) => one.people > 0).sort((a, b) => b.people - a.people),
    taps: { today: taps.filter(({ at }) => at >= since(0)).length, week: taps.filter(({ at }) => at >= since(6)).length },
    coupons30: { claimed: claims.filter(({ createdAt }) => createdAt > month).length, used: claims.filter(({ usedAt }) => usedAt !== null && usedAt > month).length },
    stands: { requested: count('requested'), accepted: count('accepted'), shipped: count('shipped'), delivered: count('delivered') },
  };
}

/* ─── places ─── */

const spotView = ({ demo: _demo, ...spot }: SpotRow): Spot => ({ ...spot, town: townHere(spot) });

export const adminCity: Handlers = forUsers({
  'admin.broadcast.estimate'(ctx, { audience, topic = 'offers' }) {
    const check = new Check();
    check.oneOf('topic', topic, TOPICS);
    const clean = checkAudience(ctx, check, audience);
    check.done();
    const people = reached(ctx, clean, topic);
    return { people: people.length, pushes: withPhone(ctx, people) };
  },
  'admin.broadcast.send'(ctx, args) {
    const check = new Check();
    const title = check.l10n('title', args.title, TEXT.broadcastTitle, true);
    const body = check.l10n('body', args.body, TEXT.broadcastBody, true);
    const audience = checkAudience(ctx, check, args.audience);
    const { link, topic = 'offers' } = args;
    check.oneOf('topic', topic, TOPICS);
    if (link?.to === 'venue') {
      const venue = ctx.db.get('venues', link.venueId);
      if (!venue || !isPublic(venue)) check.add('link', 'unknown');
    } else if (link?.to === 'event') {
      const event = ctx.db.get('events', link.eventId);
      if (!event || event.cancelled || !isVisibleEvent(ctx, event)) check.add('link', 'unknown');
    } else check.oneOf('link', link?.to, ['points', 'coupons', 'city']);
    if (args.sendAt !== undefined) {
      if (!isIso(args.sendAt)) check.add('sendAt', 'format');
      else if (ms(args.sendAt) < ctx.now - DAY / 24) check.add('sendAt', 'in_past');
      else if (ms(args.sendAt) > ctx.now + 60 * DAY) check.add('sendAt', 'too_far_ahead');
    }
    check.done();
    refuseAlcohol({ title, body });
    const sendAt = outOfQuiet(Math.max(ctx.now, args.sendAt === undefined ? ctx.now : ms(args.sendAt)));
    // No seven days may hold more than this, whichever side the others stand on. Offers and news are counted apart.
    const [most, days] = topic === 'news' ? [1, LIMITS.newsEveryDays] : [LIMITS.broadcastsPerWeek, 7];
    const near = ctx.db.all('broadcasts').filter((row) => (row.topic ?? 'offers') === topic && row.status !== 'cancelled' && Math.abs(ms(row.sendAt) - sendAt) < days * DAY).sort((a, b) => (a.sendAt < b.sendAt ? -1 : 1));
    const oldest = near[near.length - most];
    if (oldest) return overLimit('broadcasts', most, iso(ms(oldest.sendAt) + days * DAY));
    const row = ctx.db.put('broadcasts', { id: newId(ctx), title, body, link, audience, topic, status: 'scheduled', sendAt: iso(sendAt), people: 0, pushes: 0 });
    audit(ctx, 'admin.broadcast.send', { type: 'broadcast', id: row.id, label: title.pl });
    return broadcastView(ctx, sendAt <= ctx.now ? deliver(ctx, row) : row);
  },
  'admin.broadcast.cancel'(ctx, { broadcastId }) {
    const row = ctx.db.get('broadcasts', broadcastId) ?? notFound();
    if (row.status === 'cancelled') return broadcastView(ctx, row);
    if (row.status !== 'scheduled') return fail('conflict', { reason: 'too_late', id: row.id });
    audit(ctx, 'admin.broadcast.cancel', { type: 'broadcast', id: row.id, label: row.title.pl });
    return broadcastView(ctx, ctx.db.patch('broadcasts', row.id, { status: 'cancelled' }));
  },
  'admin.broadcast.list': (ctx, args) => page(ctx.db.all('broadcasts').sort(newest((row) => row.sendAt)), args, (row) => row.id, (row) => broadcastView(ctx, row)),

  'admin.business.get': business,
  'admin.business.setGoal'(ctx, { mrrGrosze, payingVenues }) {
    const check = new Check();
    check.int('mrrGrosze', mrrGrosze, 0, 1_000_000_000);
    check.int('payingVenues', payingVenues, 0, 100_000);
    check.done();
    const old = ctx.db.get('goal', 'goal') ?? GOAL;
    if (old.mrrGrosze !== mrrGrosze || old.payingVenues !== payingVenues) {
      ctx.db.put('goal', { id: 'goal', mrrGrosze, payingVenues });
      audit(ctx, 'admin.business.setGoal', { type: 'other', id: null, label: `${mrrGrosze / 100} zł, ${payingVenues}` });
    }
    return business(ctx);
  },

  'admin.stands.list'(ctx, args) {
    const rows = ctx.db.all('standOrders').filter(({ status }) => args.status === undefined || status === args.status).sort(newest((row) => row.createdAt));
    return page(rows, args, (row) => row.id, (row) => adminOrder(ctx, row));
  },
  'admin.stands.update'(ctx, { orderId, status, paid, tracking, reason }) {
    let order = ctx.db.get('standOrders', orderId) ?? notFound();
    const check = new Check();
    if (status !== undefined) check.oneOf('status', status, ['requested', 'accepted', 'shipped', 'delivered', 'cancelled']);
    if (paid !== undefined) check.oneOf('paid', paid, [true, false]);
    const number = tracking === undefined ? undefined : check.optional('tracking', tracking, 80);
    const words = check.text('reason', reason, TEXT.reason, { required: status === 'cancelled' && order.status !== 'cancelled' });
    check.done();
    const before = order;
    if (paid !== undefined && paid !== order.paid) {
      if (order.status === 'cancelled') return notAllowed('state');
      order = ctx.db.patch('standOrders', order.id, { paid, updatedAt: ctx.at });
      const waits = ctx.db.by('queue', 'refId', order.id).some((row) => row.open);
      // The money came: the order is back in the queue, ready to be sent.
      if (paid && order.status === 'accepted' && !waits && status === undefined) enqueue(ctx, 'stand_order', order.id);
    }
    if (number !== undefined && number !== order.tracking) order = ctx.db.patch('standOrders', order.id, { tracking: number, updatedAt: ctx.at });
    if (status !== undefined && status !== order.status) order = moveOrder(ctx, postNow(ctx), order, status, { reason: words });
    if (order !== before) audit(ctx, 'admin.stands.update', orderTarget(ctx, order), [status ?? '', words].filter(Boolean).join('. '));
    return adminOrder(ctx, order);
  },

  'admin.events.list': (ctx, args) => page(sortEvents(ctx, ctx.db.all('events'), args.when), args, (row) => row.id, (row) => eventDetail(ctx, row)),
  'admin.events.save'(ctx, { eventId, event }) {
    const row = saveEvent(ctx, null, eventId, event, event?.place ?? null);
    audit(ctx, 'admin.events.save', { type: 'event', id: row.id, label: row.title.pl });
    return eventDetail(ctx, row);
  },
  'admin.events.cancel'(ctx, { eventId }) {
    const old = ctx.db.get('events', eventId);
    const row = cancelEvent(ctx, old);
    if (!old?.cancelled) audit(ctx, 'admin.events.cancel', { type: 'event', id: row.id, label: row.title.pl });
    return eventDetail(ctx, row);
  },

  'admin.spots.list': (ctx) => ctx.db.all('spots').sort((a, b) => (plain(a.name.pl) < plain(b.name.pl) ? -1 : 1)).map(spotView),
  'admin.spots.save'(ctx, { spotId, spot }) {
    const old = spotId === undefined ? undefined : (ctx.db.get('spots', spotId) ?? notFound());
    const input = spot ?? ({} as typeof spot);
    const check = new Check();
    const name = check.l10n('name', input.name, TEXT.venueName, true);
    const note = check.l10n('note', input.note, TEXT.menuNote);
    const town = checkPin(check, input);
    const address = check.optional('address', input.address, TEXT.address);
    const priceGrosze = check.int('priceGrosze', input.priceGrosze, 0, 1_000_000);
    const stayMin = check.int('stayMin', input.stayMin, 5, 480);
    if (!Array.isArray(input.moods) || input.moods.some((one) => !(one in MOODS))) check.add('moods', 'unknown');
    if (!Array.isArray(input.interests) || input.interests.some((one) => !(one in INTERESTS))) check.add('interests', 'unknown');
    check.oneOf('active', input.active, [true, false]);
    if (input.kind !== undefined) check.oneOf('kind', input.kind, Object.keys(SPOT_KINDS));
    if (input.check !== undefined && (!Array.isArray(input.check) || input.check.some((one) => one !== 'hours' && one !== 'price'))) check.add('check', 'unknown');
    const district = check.optional('district', input.district, TEXT.venueName);
    const link = checkLink(check, 'link', input.link);
    const week = input.week ? checkWeek(check, 'week', input.week) : null;
    if (week) checkWeekOverlaps(check, 'week', week);
    check.done();
    const row = ctx.db.put('spots', {
      id: old?.id ?? newId(ctx), name, note, lat: input.lat, lng: input.lng, address, priceGrosze, stayMin, moods: uniq<Mood>(input.moods), interests: uniq<InterestId>(input.interests), week,
      // A panel that does not know these fields yet leaves them as they were.
      kind: input.kind ?? old?.kind ?? 'landmark', district: input.district === undefined ? (old?.district ?? null) : district,
      check: input.check ? uniq(input.check) : (old?.check ?? []), link: input.link === undefined ? (old?.link ?? null) : link,
      cover: newPhoto(ctx, 'cover', input.cover, 'spot', old?.cover ?? null), active: input.active, ...(town && { town }), ...(old?.demo ? { demo: true as const } : {}),
    });
    audit(ctx, 'admin.spots.save', { type: 'spot', id: row.id, label: name.pl });
    return spotView(row);
  },
  'admin.spots.remove'(ctx, { spotId }) {
    const spot = ctx.db.get('spots', spotId);
    if (spot) {
      ctx.db.remove('spots', spot.id);
      audit(ctx, 'admin.spots.remove', { type: 'spot', id: spot.id, label: spot.name.pl });
    }
    return { ok: true };
  },

  'admin.flags.list': (ctx) => flags(ctx),
  'admin.flags.set'(ctx, { key, on }) {
    const check = new Check();
    check.oneOf('key', key, FLAGS);
    check.oneOf('on', on, [true, false]);
    check.done();
    if (flagOn(ctx, key) !== on) {
      ctx.db.put('flags', { id: key, on, updatedAt: ctx.at });
      audit(ctx, 'admin.flags.set', { type: 'flag', id: key, label: key }, on ? 'on' : 'off');
    }
    return flags(ctx);
  },
  'admin.audit.list'(ctx, args) {
    const words = plain(String(args.q ?? '')).split(/\s+/).filter(Boolean);
    const rows = ctx.db.all('audit')
      .filter(({ target }) => args.targetId === undefined || target.id === args.targetId)
      .filter(({ actor, action, target, note }) => words.every((word) => plain(`${actor} ${action} ${target.label} ${note ?? ''}`).includes(word)))
      .sort(newest((row) => row.at));
    return page(rows, args, (row) => row.id, auditView);
  },
});

const flags = (ctx: Ctx) => FLAGS.map((key: FlagKey) => ({ key, on: flagOn(ctx, key), updatedAt: ctx.db.get('flags', key)?.updatedAt ?? null }));
