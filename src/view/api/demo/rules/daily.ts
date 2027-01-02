/** „Niespodzianka dnia”. The database says the same in `private.daily_*`: same numbers, same order, same roll. */
import type { Daily, DailyPrize, DateKey, Id, TownRef } from '../../contract';
import { COUPON, DAILY, POINTS } from '../../../config/business';
import { newCode, newId, newToken, notFound, type Ctx, type UserCtx } from '../context';
import type { ClaimRow, DailyRow, OfferRow, VenueRow } from '../schema';
import { DAY, addDays, dateOf, instant, iso, ms } from '../time';
import { audienceOf, usableBetween } from './audience';
import { claimView } from './coupons';
import { CLAIMS_WINDOW, leftOf, offerStatus, publicVenues } from './venues';

/** FNV-1a of an ASCII text: the same number here and in the database, so both can be asked the same question. */
export function roll(text: string, of: number): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return hash % of;
}

const rowOf = (ctx: Ctx, personId: Id, date: DateKey): DailyRow | undefined => ctx.db.get('daily', `${personId}:${date}`);
const small = (key: string): number => DAILY.points[roll(`${key}|points`, DAILY.points.length)] ?? DAILY.points[0];
/** What everybody without an account has on this day. */
export const guestPoints = (date: DateKey): number => small(`${date}|guest`);

function prizeOf(ctx: Ctx, row: DailyRow): DailyPrize {
  if (row.kind === 'double') return { kind: 'double', points: row.points, usedAt: row.usedAt };
  const claim = row.claimId === null ? undefined : ctx.db.get('claims', row.claimId);
  if (row.kind === 'offer') return { kind: 'offer', claim: claimView(ctx, claim ?? notFound()) };
  return { kind: 'points', points: row.points };
}

export function dailyView(ctx: Ctx): Daily {
  const date = dateOf(ctx.now);
  const nextAt = iso(instant(addDays(date, 1), '00:00'));
  if (!ctx.me) return { date, prize: null, waits: true, done: 0, nextAt };
  const row = rowOf(ctx, ctx.me.id, date);
  const before = rowOf(ctx, ctx.me.id, addDays(date, -1))?.run ?? 0;
  return { date, prize: row ? prizeOf(ctx, row) : null, waits: false, done: row ? ((row.run - 1) % DAILY.days) + 1 : before % DAILY.days, nextAt };
}

/** Pieces of an offer that went out of the scratch card on a day. One given back still counts: the day had it. */
export const dailyOut = (ctx: Ctx, offerId: Id, date: DateKey) => {
  const all = ctx.db.by('claims', 'offerId', offerId).filter(({ daily }) => daily !== undefined);
  return { today: all.filter(({ daily }) => daily === date).length, given: all.length, used: all.filter(({ status }) => status === 'used').length };
};

/** How long a coupon out of the scratch card lives: a week, never longer than its offer. */
const until = (offer: OfferRow, now: number): number => Math.min(now + COUPON.weekDays * DAY, offer.validTo === null ? Infinity : ms(offer.validTo));

/** Offers their venues put into the scratch card, of which this person can have one today. The oldest first. */
function inTheCard(ctx: UserCtx, town: TownRef | null, date: DateKey): { venue: VenueRow; offer: OfferRow }[] {
  const mine = ctx.db.by('claims', 'personId', ctx.me.id);
  if (mine.filter(({ createdAt }) => createdAt > iso(ctx.now - CLAIMS_WINDOW)).length >= COUPON.perDay) return [];
  return publicVenues(ctx, town)
    .flatMap((venue) => ctx.db.by('offers', 'venueId', venue.id).map((offer) => ({ venue, offer })))
    .filter(({ venue, offer }) => {
      if (!offer.daily || offer.removedAt !== null || !['points', 'every_tap'].includes(audienceOf(offer).type)) return false;
      if (offerStatus(ctx, offer) !== 'live' || leftOf(ctx, offer) === 0 || dailyOut(ctx, offer.id, date).today >= offer.daily) return false;
      const had = mine.filter(({ offerId }) => offerId === offer.id);
      if (had.some(({ status }) => status === 'active')) return false;
      if (offer.perGuest !== null && had.filter(({ status }) => status === 'used').length >= offer.perGuest) return false;
      return usableBetween(venue, offer.window, ctx.now, until(offer, ctx.now));
    })
    .sort((a, b) => (a.offer.createdAt === b.offer.createdAt ? (a.offer.id < b.offer.id ? -1 : 1) : a.offer.createdAt < b.offer.createdAt ? -1 : 1));
}

function giveCoupon(ctx: UserCtx, venue: VenueRow, offer: OfferRow, date: DateKey): ClaimRow {
  return ctx.db.put('claims', {
    id: newId(ctx), personId: ctx.me.id, offerId: offer.id, venueId: venue.id, title: offer.title, terms: offer.terms, reward: offer.reward,
    cost: 0, keep: 'week', window: offer.window, crew: null, daily: date, token: newToken(ctx),
    code: newCode(ctx, COUPON.codeLength, (code) => ctx.db.by('claims', 'code', code).some((row) => row.createdAt > iso(ctx.now - (COUPON.weekDays + 1) * DAY))),
    status: 'active', createdAt: ctx.at, expiresAt: iso(until(offer, ctx.now)), extended: false, usedAt: null, usedBy: null,
  });
}

/** Opens today's. Opened before, also on another phone, it changes nothing. */
export function openDaily(ctx: UserCtx, town: TownRef | null, asGuest: boolean): void {
  const { me } = ctx;
  const date = dateOf(ctx.now);
  if (rowOf(ctx, me.id, date)) return;
  const run = (rowOf(ctx, me.id, addDays(date, -1))?.run ?? 0) + 1;
  const key = `${date}|${me.id}`;
  const put = (kind: DailyRow['kind'], points: number, claimId: Id | null = null): void => {
    ctx.db.put('daily', { id: `${me.id}:${date}`, personId: me.id, date, at: ctx.at, run, kind, points, claimId, usedAt: null });
    if (kind === 'points') ctx.db.put('ledger', { id: newId(ctx), personId: me.id, at: ctx.at, points, reason: 'daily', venueId: null, note: null });
  };
  // What was shown before there was an account is what the account gets.
  if (asGuest) return put('points', guestPoints(date));
  if (run % DAILY.days === 0) return put('points', DAILY.seventh);
  const share = roll(`${key}|what`, 100);
  if (share < DAILY.offerShare) {
    const all = inTheCard(ctx, town, date);
    const one = all[roll(`${key}|offer`, all.length || 1)];
    if (one) return put('offer', 0, giveCoupon(ctx, one.venue, one.offer, date).id);
  } else if (share < DAILY.offerShare + DAILY.doubleShare) {
    // Who has been somewhere today already would get a promise hard to keep.
    const out = ctx.db.by('taps', 'personId', me.id).some((tap) => !tap.test && dateOf(ms(tap.at)) === date);
    if (!out) return put('double', POINTS.visit);
  }
  put('points', small(key));
}

/** „Wizyta liczy się podwójnie”: today's surprise, as long as no visit has used it. */
export function doubleOf(ctx: Ctx): DailyRow | null {
  const row = ctx.me ? rowOf(ctx, ctx.me.id, dateOf(ctx.now)) : undefined;
  return row?.kind === 'double' && row.usedAt === null ? row : null;
}
