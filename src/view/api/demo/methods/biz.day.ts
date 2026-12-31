/** The working day: what happens now, results, coupons at the bar and bookings. */
import type { BizHint, BizResults, BizToday, BookingStatus, DateKey, RedeemCheck, Redeemed, Weekday } from '../../contract';
import { cleanCode, parseLink } from '../../contract';
import { BOOKING, COUPON, DAY_STARTS, LIMITS, RENEWAL, TEXT } from '../../../config/business';
import {
  Check, count, ensureBelow, fail, forUsers, localeOf, newId, newest, notAllowed, notFound, page, strangerName, type Ctx, type Handlers, type UserCtx,
} from '../context';
import type { BookingRow, ClaimRow, VenueRow } from '../schema';
import { DAY, MINUTE, addDays, dateOf, daysBetween, exactInstant, instant, isDate, isTime, iso, ms, toLocal, weekdayOf, workDayOf } from '../time';
import { bizBookingView, bookingVars, nextStatuses, seatsTaken } from '../rules/bookings';
import { notNow, visitsOf } from '../rules/audience';
import { hasHours, openSpans, openState } from '../rules/hours';
import { bizPrefsOf, notify } from '../rules/notify';
import { waitingLetters } from '../rules/letters';
import { memberOf, needFlag } from '../rules/people';
import { bookingHours, holdsPlace, limitsOf, planOf } from '../rules/venues';
import { venueRank } from '../../../config/ranks';
import { kindOf } from './biz.orders';
import { checkWeek } from './venues';
import { checkWeekOverlaps, guestsIn, lastTapOf, tapsOf, venueOf } from './biz.shared';

/** The moment a day at work begins. */
const dayStart = (date: DateKey, venue: VenueRow): string => iso(instant(date, DAY_STARTS, venue.timezone));

const CAME: ReadonlySet<BookingStatus> = new Set(['confirmed', 'arrived']);
const COUNTED: ReadonlySet<BookingStatus> = new Set(['confirmed', 'arrived', 'no_show']);
const people = (rows: readonly BookingRow[]): number => rows.reduce((sum, { party }) => sum + party, 0);

/* ─── today ─── */

/** One thing worth doing now, the most urgent first. The staff hears only about what the staff can do. */
function hintFor(ctx: Ctx, venue: VenueRow): BizHint | null {
  const { db } = ctx;
  const owner = ctx.role === 'owner';
  const mine = memberOf(ctx, venue.id, ctx.me?.id);
  const waiting = db.by('bookings', 'venueId', venue.id).filter(({ status, startsAt }) => status === 'pending' && startsAt > ctx.at).length;
  if (waiting) return { key: 'answer_bookings', count: waiting };
  if (venue.inReview || venue.status === 'pending') return { key: 'waiting_for_tapi' };
  if (!owner || (mine && !bizPrefsOf(mine).hints)) return null;
  if (!hasHours(venue)) return { key: 'add_hours' };
  if (venue.status !== 'verified') return { key: 'finish_card' };
  if (planOf(ctx, venue) !== 'base' && venue.planUntil !== null && ms(venue.planUntil) <= ctx.now + RENEWAL.remindDaysBefore * DAY) {
    return { key: venue.planBy === 'trial' ? 'trial_ending' : 'plan_ending', at: venue.planUntil };
  }
  if (!venue.photos.length) return { key: 'add_photo' };
  if (!(db.get('menus', venue.id)?.sections ?? []).some(({ items }) => items.length)) return { key: 'add_menu' };
  const offers = db.by('offers', 'venueId', venue.id).filter((offer) => holdsPlace(ctx, offer));
  if (!offers.length) return { key: 'add_offer' };
  const unanswered = db.by('reviews', 'venueId', venue.id).filter(({ reply, at }) => reply === null && at > iso(ctx.now - 30 * DAY)).length;
  if (unanswered) return { key: 'answer_reviews', count: unanswered };
  const ending = offers.filter(({ validTo }) => validTo !== null && ms(validTo) <= ctx.now + 2 * DAY).sort((a, b) => ((a.validTo ?? '') < (b.validTo ?? '') ? -1 : 1))[0];
  if (ending?.validTo) return { key: 'offer_ending', offerId: ending.id, at: ending.validTo };
  const stand = db.by('stands', 'venueId', venue.id).some(({ type }) => type === 'stand');
  if (!stand && !db.by('standOrders', 'venueId', venue.id).some((order) => kindOf(order) === 'stand' && ['requested', 'accepted', 'shipped'].includes(order.status))) return { key: 'order_stand' };
  const last = lastTapOf(ctx, venue.id) ?? venue.publicSince;
  const quiet = last === null ? 0 : Math.floor((ctx.now - ms(last)) / DAY);
  return quiet >= LIMITS.quietVenueDays ? { key: 'quiet', days: quiet } : null;
}

function today(ctx: Ctx, venue: VenueRow): BizToday {
  const date = workDayOf(ctx.now, venue.timezone);
  const from = dayStart(date, venue);
  const to = dayStart(addDays(date, 1), venue);
  const inside = (at: string | null): boolean => at !== null && at >= from && at < to;
  const taps = tapsOf(ctx, venue.id);
  const mine = taps.filter(({ at }) => inside(at));
  const weekFrom = dayStart(addDays(date, -7), venue);
  const weekTo = iso(ms(weekFrom) + (ctx.now - ms(from)));
  const bookings = ctx.db.by('bookings', 'venueId', venue.id);
  const todays = bookings.filter(({ startsAt }) => inside(startsAt));
  const seated = todays.filter(({ status }) => CAME.has(status));
  const next = todays.filter(({ status, startsAt }) => (status === 'pending' || status === 'confirmed') && startsAt > ctx.at).sort((a, b) => (a.startsAt < b.startsAt ? -1 : 1))[0];
  const claims = ctx.db.by('claims', 'venueId', venue.id);
  const feed: BizToday['feed'] = [
    ...mine.map(({ at, visitNo }) => ({ at, kind: visitNo === 1 ? 'first_tap' as const : 'tap' as const })),
    ...claims.flatMap(({ usedAt, title }) => (usedAt !== null && inside(usedAt) ? [{ at: usedAt, kind: 'coupon' as const, title }] : [])),
    ...claims.filter(({ createdAt }) => inside(createdAt)).map(({ createdAt, title }) => ({ at: createdAt, kind: 'claim' as const, title })),
    ...ctx.db.by('stories', 'venueId', venue.id).filter(({ publishedAt, removedAt }) => removedAt === null && inside(publishedAt)).map(({ publishedAt }) => ({ at: publishedAt, kind: 'story' as const })),
    ...bookings.filter(({ source, createdAt }) => source === 'app' && inside(createdAt)).map(({ createdAt }) => ({ at: createdAt, kind: 'booking' as const })),
    ...ctx.db.by('reviews', 'venueId', venue.id).filter(({ at }) => inside(at)).map(({ at }) => ({ at, kind: 'review' as const })),
  ];
  return {
    date,
    open: openState(venue, ctx.now),
    closedToday: venue.closedOn === date,
    taps: { today: mine.length, weekAgo: taps.filter(({ at }) => at >= weekFrom && at < weekTo).length, newGuests: guestsIn(mine).new },
    bookings: {
      pending: todays.filter(({ status }) => status === 'pending').length, confirmed: seated.length, guests: people(seated),
      next: next ? bizBookingView(ctx, next, venue.timezone) : null,
    },
    coupons: {
      used: claims.filter(({ usedAt }) => inside(usedAt)).length, active: claims.filter(({ status }) => status === 'active').length,
      claimed: claims.filter(({ createdAt }) => inside(createdAt)).length,
    },
    points: mine.reduce((sum, { earned }) => sum + earned, 0),
    letters: waitingLetters(ctx, venue.id),
    hint: hintFor(ctx, venue),
    feed: feed.filter(({ at }) => at <= ctx.at).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 20),
  };
}

/* ─── results ─── */

/** Now, and how many of them began in these days. Never who. */
function followersIn(ctx: Ctx, venueId: string, start: string, end: string): NonNullable<BizResults['followers']> {
  const rows = ctx.db.by('follows', 'venueId', venueId);
  return { now: rows.length, new: rows.filter(({ at }) => at >= start && at < end).length };
}

function results(ctx: Ctx, venue: VenueRow, from: DateKey, to: DateKey): BizResults {
  const length = daysBetween(from, to) + 1;
  const range = (first: DateKey, last: DateKey) => {
    const start = dayStart(first, venue);
    const end = dayStart(addDays(last, 1), venue);
    const inside = (at: string | null): boolean => at !== null && at >= start && at < end;
    const claims = ctx.db.by('claims', 'venueId', venue.id);
    return {
      taps: tapsOf(ctx, venue.id).filter(({ at }) => inside(at)),
      claimed: claims.filter(({ createdAt }) => inside(createdAt)),
      used: claims.filter(({ status, usedAt }) => status === 'used' && inside(usedAt)),
      bookings: ctx.db.by('bookings', 'venueId', venue.id).filter(({ status, startsAt }) => COUNTED.has(status) && inside(startsAt)),
      reviews: ctx.db.by('reviews', 'venueId', venue.id).filter(({ at }) => inside(at)),
      views: ctx.db.by('views', 'venueId', venue.id).reduce((sum, row) => (row.date >= first && row.date <= last ? sum + row.count : sum), 0),
    };
  };
  const cameIn = (rows: readonly BookingRow[]): number => people(rows.filter(({ status }) => CAME.has(status)));
  const missed = (rows: readonly BookingRow[]): number => rows.filter(({ status }) => status === 'no_show').length;
  const stars = (rows: readonly { stars: number }[]): number | null =>
    (rows.length ? Math.round((rows.reduce((sum, row) => sum + row.stars, 0) / rows.length) * 10) / 10 : null);
  const now = range(from, to);
  const day = (at: string): DateKey => workDayOf(ms(at), venue.timezone);

  const days = new Map(Array.from({ length }, (_, i) => addDays(from, i)).map((date) => [date, { date, taps: 0, coupons: 0, bookings: 0 }]));
  const hours = new Map<string, { weekday: Weekday; hour: number; taps: number }>();
  const add = (at: string, what: 'taps' | 'coupons' | 'bookings'): void => {
    const one = days.get(day(at));
    if (one) one[what] += 1;
  };
  for (const { at } of now.taps) {
    add(at, 'taps');
    // One in the morning on Saturday still belongs to Friday, here as in the days.
    const weekday = weekdayOf(day(at));
    const { hour } = toLocal(ms(at), venue.timezone);
    const cell = hours.get(`${weekday}.${hour}`) ?? { weekday, hour, taps: 0 };
    cell.taps += 1;
    hours.set(`${weekday}.${hour}`, cell);
  }
  for (const { usedAt } of now.used) if (usedAt !== null) add(usedAt, 'coupons');
  for (const { startsAt } of now.bookings) add(startsAt, 'bookings');

  const offers = new Map<string, BizResults['offers'][number]>();
  for (const claim of now.used) {
    const row = offers.get(claim.offerId) ?? { id: claim.offerId, title: ctx.db.get('offers', claim.offerId)?.title ?? claim.title, used: 0 };
    row.used += 1;
    offers.set(claim.offerId, row);
  }

  const beforeFrom = addDays(from, -length);
  const since = venue.publicSince ?? venue.createdAt;
  const before = day(since) <= beforeFrom ? range(beforeFrom, addDays(from, -1)) : null;
  const old = guestsIn(before?.taps ?? []);
  const { reviews } = now;
  return {
    from, to,
    taps: now.taps.length,
    guests: guestsIn(now.taps),
    coupons: { claimed: now.claimed.length, used: now.used.length },
    bookings: { count: now.bookings.length, guests: cameIn(now.bookings), noShows: missed(now.bookings) },
    reviews: { count: reviews.length, average: stars(reviews) },
    views: now.views,
    // Money is the owner's own business, also inside the team.
    averageBillGrosze: ctx.role === 'owner' ? (venue.averageBillGrosze ?? null) : null,
    rank: venueRank(tapsOf(ctx, venue.id).length),
    followers: followersIn(ctx, venue.id, dayStart(from, venue), dayStart(addDays(to, 1), venue)),
    days: [...days.values()],
    hours: [...hours.values()].sort((a, b) => a.weekday - b.weekday || a.hour - b.hour),
    offers: [...offers.values()].sort((a, b) => b.used - a.used),
    before: before ? {
      taps: before.taps.length, guests: old.unique, newGuests: old.new, returning: old.returning, coupons: before.used.length, claimed: before.claimed.length,
      bookings: before.bookings.length, bookedGuests: cameIn(before.bookings), noShows: missed(before.bookings), views: before.views,
      reviews: before.reviews.length, average: stars(before.reviews),
    } : null,
  };
}

/* ─── coupons at the bar ─── */

const WRONG_COUPONS = 'wrong_coupon';
const COUPON_WINDOW = 10 * MINUTE;

const yes = (ctx: Ctx, claim: ClaimRow): RedeemCheck => ({
  ok: true, visits: claim.personId === null ? 0 : visitsOf(ctx, claim.venueId, claim.personId), crew: claim.crew ?? null, claimId: claim.id, title: claim.title, terms: claim.terms, reward: claim.reward,
  guest: claim.personId === null ? '' : strangerName(ctx.db.get('people', claim.personId), localeOf(ctx)), expiresAt: claim.expiresAt,
});
function no(claim: ClaimRow): RedeemCheck {
  if (claim.status === 'used') return { ok: false, why: 'used', at: claim.usedAt };
  return { ok: false, why: claim.status === 'cancelled' ? 'cancelled' : 'expired', at: claim.status === 'cancelled' ? null : claim.expiresAt };
}
const works = (ctx: Ctx, claim: ClaimRow): boolean => claim.status === 'active' && claim.expiresAt > ctx.at;

function findClaim(ctx: Ctx, typed: unknown): ClaimRow | undefined {
  const text = String(typed ?? '').trim();
  const token = parseLink(text)?.code ?? text;
  const code = cleanCode(text);
  return ctx.db.by('claims', 'token', token)[0]
    // Letters may come back after a day: the latest coupon with them is the one on the guest's screen.
    ?? (code.length === COUPON.codeLength ? [...ctx.db.by('claims', 'code', code)].sort(newest((row) => row.createdAt))[0] : undefined);
}
function noteWrong(ctx: UserCtx): void {
  count(ctx, ctx.me.id, WRONG_COUPONS);
}

/* ─── bookings ─── */

const bookingRow = (ctx: Ctx, venueId: string, id: string): BookingRow => {
  const row = ctx.db.get('bookings', id);
  return row?.venueId === venueId ? row : notFound();
};
function checkDay(field: string, date: unknown): void {
  if (!isDate(date)) fail('invalid', { fields: { [field]: 'format' } });
}
function ensureSeats(ctx: Ctx, venue: VenueRow, start: number, end: number, party: number, except?: string): void {
  const left = venue.booking.seats - seatsTaken(ctx, venue.id, start, end, except);
  if (left < party) fail('full', { left: Math.max(0, left) });
}

export const day: Handlers = forUsers({
  'biz.today.get': (ctx, { venueId }) => today(ctx, venueOf(ctx, { venueId })),
  'biz.results.get'(ctx, { venueId, from, to }) {
    const venue = venueOf(ctx, { venueId });
    checkDay('from', from);
    checkDay('to', to);
    const last = workDayOf(ctx.now, venue.timezone);
    const check = new Check();
    if (to > last) check.add('to', 'too_far_ahead');
    if (from > to) check.add('from', 'too_big');
    check.done();
    if (from < addDays(last, 1 - limitsOf(ctx, venue).resultsDays)) return notAllowed('plan');
    return results(ctx, venue, from, to);
  },

  'biz.redeem.preview'(ctx, { venueId, code }) {
    ensureBelow(ctx, ctx.me.id, WRONG_COUPONS, COUPON_WINDOW, 'code_attempts', COUPON.wrongCodes);
    const claim = findClaim(ctx, code);
    if (!claim || claim.venueId !== venueId) {
      noteWrong(ctx);
      return { ok: false, why: claim ? 'other_venue' : 'unknown', at: null };
    }
    if (!works(ctx, claim)) return no(claim);
    const later = notNow(venueOf(ctx, { venueId }), claim, ctx.now);
    if (later) return { ok: false, why: 'not_now', at: later.at };
    const longer = iso(Math.max(ms(claim.expiresAt), ctx.now + COUPON.confirmSeconds * 1_000));
    return yes(ctx, claim.extended ? claim : ctx.db.patch('claims', claim.id, { extended: true, expiresAt: longer }));
  },
  'biz.redeem.confirm'(ctx, { venueId, claimId, crewHere }) {
    ensureBelow(ctx, ctx.me.id, WRONG_COUPONS, COUPON_WINDOW, 'code_attempts', COUPON.wrongCodes);
    const claim = ctx.db.get('claims', claimId);
    if (!claim || claim.venueId !== venueId) {
      noteWrong(ctx);
      return { ok: false, why: claim ? 'other_venue' : 'unknown', at: null };
    }
    // Same hands, lost answer: still TAK. Anybody else hears that it is used.
    if (claim.status === 'used' && claim.usedBy === ctx.me.id) return yes(ctx, claim);
    if (!works(ctx, claim)) return no(claim);
    // The hour that was good a moment ago is still good while the guest stands at the bar.
    const later = notNow(venueOf(ctx, { venueId }), claim, ctx.now, COUPON.confirmSeconds * 1_000);
    if (later) return { ok: false, why: 'not_now', at: later.at };
    if (claim.crew && crewHere !== true) return fail('invalid', { fields: { crewHere: 'required' } });
    return yes(ctx, ctx.db.patch('claims', claim.id, { status: 'used', usedAt: ctx.at, usedBy: ctx.me.id }));
  },
  'biz.redeem.recent'(ctx, { venueId, ...args }) {
    const rows = ctx.db.by('claims', 'venueId', venueId).filter(({ status }) => status === 'used').sort(newest((row) => row.usedAt ?? ''));
    return page(rows, args, (row) => row.id, (row): Redeemed => {
      const person = row.usedBy === null ? undefined : ctx.db.get('people', row.usedBy);
      return { id: row.id, at: row.usedAt ?? row.createdAt, offerId: row.offerId, title: row.title, by: person ? strangerName(person, localeOf(ctx)) : null };
    });
  },

  'biz.bookings.list'(ctx, { venueId, date }) {
    const venue = venueOf(ctx, { venueId });
    checkDay('date', date);
    const zone = venue.timezone;
    return {
      date,
      open: openSpans(bookingHours(venue), addDays(date, -1), 3).some(({ start, end }) => dateOf(start, zone) <= date && dateOf(end - 1, zone) >= date),
      seats: venue.booking.seats,
      bookings: ctx.db.by('bookings', 'venueId', venue.id).filter((row) => row.date === date)
        .sort((a, b) => (a.startsAt === b.startsAt ? (a.createdAt < b.createdAt ? -1 : 1) : a.startsAt < b.startsAt ? -1 : 1))
        .map((row) => bizBookingView(ctx, row, zone)),
    };
  },
  'biz.bookings.days'(ctx, { venueId, from, to }) {
    checkDay('from', from);
    checkDay('to', to);
    const length = daysBetween(from, to) + 1;
    if (length < 1 || length > 62) return fail('invalid', { fields: { to: length < 1 ? 'too_small' : 'too_far_ahead' } });
    const rows = ctx.db.by('bookings', 'venueId', venueId);
    return Array.from({ length }, (_, i) => addDays(from, i)).map((date) => {
      const mine = rows.filter((row) => row.date === date);
      const seated = mine.filter(({ status }) => CAME.has(status));
      return { date, pending: mine.filter(({ status }) => status === 'pending').length, confirmed: seated.length, guests: people(seated) };
    });
  },
  'biz.bookings.create'(ctx, { venueId, date, time, party, name, phone, staffNote, overbook }) {
    const venue = venueOf(ctx, { venueId });
    needFlag(ctx, 'bookings');
    if (!limitsOf(ctx, venue).bookings) return notAllowed('plan');
    if (venue.status === 'suspended') return notAllowed('state');
    const check = new Check();
    const today = dateOf(ctx.now, venue.timezone);
    if (!isDate(date)) check.add('date', 'format');
    else if (date < addDays(today, -1)) check.add('date', 'in_past');
    else if (date > addDays(today, BOOKING.daysAhead)) check.add('date', 'too_far_ahead');
    if (!isTime(time)) check.add('time', 'format');
    check.int('party', party, 1, BOOKING.bounds.seats[1]);
    const who = check.text('name', name, TEXT.bookingName, { required: true });
    const number = check.phone('phone', phone);
    const words = check.optional('staffNote', staffNote, TEXT.bookingNote);
    check.done();
    const start = exactInstant(date, time, venue.timezone);
    if (start === null) return fail('invalid', { fields: { time: 'unknown' } });
    const end = start + venue.booking.stayMin * MINUTE;
    if (!overbook) ensureSeats(ctx, venue, start, end, party);
    const row = ctx.db.put('bookings', {
      id: newId(ctx), venueId: venue.id, personId: null, source: 'manual', status: 'confirmed', date, time, startsAt: iso(start), endsAt: iso(end), party, name: who,
      phone: number, note: null, staffNote: words, reason: null, cancelledBy: null, createdAt: ctx.at, changedAt: ctx.at, reminded: false,
    });
    return bizBookingView(ctx, row, venue.timezone);
  },
  'biz.bookings.setStatus'(ctx, { venueId, bookingId, status, reason }) {
    const venue = venueOf(ctx, { venueId });
    const row = bookingRow(ctx, venue.id, bookingId);
    const check = new Check();
    const words = check.optional('reason', reason, TEXT.reason);
    check.done();
    if (row.status === status) return bizBookingView(ctx, row, venue.timezone);
    if (!nextStatuses(ctx, row, venue.timezone).includes(status)) {
      // The guest called it off, or nobody answered in time: the list on the screen is old.
      return row.status === 'cancelled' || row.status === 'expired' ? fail('conflict', { reason: 'changed', id: row.id }) : notAllowed('state');
    }
    if (row.status === 'declined') ensureSeats(ctx, venue, ms(row.startsAt), ms(row.endsAt), row.party, row.id);
    const refusal = status === 'declined' || status === 'cancelled';
    const changed = ctx.db.patch('bookings', row.id, {
      status, changedAt: ctx.at, reason: refusal ? words : null, cancelledBy: status === 'cancelled' ? 'venue' : null,
    });
    const kind = ({ confirmed: 'booking_confirmed', declined: 'booking_declined', cancelled: 'booking_cancelled' } as const)[status as 'confirmed'];
    if (kind && row.personId !== null) notify(ctx, { to: row.personId, kind, link: { to: 'booking', bookingId: row.id }, vars: bookingVars(row, venue, words ?? '') });
    return bizBookingView(ctx, changed, venue.timezone);
  },
  'biz.bookings.setNote'(ctx, { venueId, bookingId, staffNote }) {
    const venue = venueOf(ctx, { venueId });
    const row = bookingRow(ctx, venue.id, bookingId);
    const check = new Check();
    const words = check.optional('staffNote', staffNote, TEXT.bookingNote);
    check.done();
    return bizBookingView(ctx, ctx.db.patch('bookings', row.id, { staffNote: words }), venue.timezone);
  },
  'biz.bookings.settings': (ctx, { venueId }) => venueOf(ctx, { venueId }).booking,
  'biz.bookings.saveSettings'(ctx, { venueId, settings }) {
    const venue = venueOf(ctx, { venueId });
    const check = new Check();
    const { bounds } = BOOKING;
    const sent = settings ?? ({} as typeof settings);
    check.oneOf('enabled', sent.enabled, [true, false]);
    check.oneOf('slotMin', sent.slotMin, [15, 30, 60]);
    const seats = check.int('seats', sent.seats, bounds.seats[0], bounds.seats[1]);
    const stayMin = check.int('stayMin', sent.stayMin, bounds.stayMin[0], bounds.stayMin[1]);
    const maxParty = check.int('maxParty', sent.maxParty, bounds.maxParty[0], Math.min(bounds.maxParty[1], seats));
    const leadMin = check.int('leadMin', sent.leadMin, bounds.leadMin[0], bounds.leadMin[1]);
    const autoConfirmUpTo = check.int('autoConfirmUpTo', sent.autoConfirmUpTo, 0, bounds.maxParty[1]);
    const hours = sent.hours === null || sent.hours === undefined ? null : checkWeek(check, 'hours', sent.hours);
    if (hours) checkWeekOverlaps(check, 'hours', hours);
    check.done();
    if (sent.enabled && !limitsOf(ctx, venue).bookings) return notAllowed('plan');
    return ctx.db.patch('venues', venue.id, { booking: { enabled: sent.enabled, slotMin: sent.slotMin, seats, stayMin, maxParty, leadMin, autoConfirmUpTo, hours } }).booking;
  },
});
