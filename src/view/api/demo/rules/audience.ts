/** Who an offer is for and how long a coupon taken from it lives. The database says the same in `claim_block` and `claim_until`. */
import type { Id, OfferAudience, OfferKeep, OfferWindow } from '../../contract';
import { COUPON, DAY_STARTS, TAP } from '../../../config/business';
import type { Ctx } from '../context';
import type { ClaimRow, OfferRow, VenueRow } from '../schema';
import { DAY, HOUR, MINUTE, addDays, dateOf, instant, iso, ms, workDayOf } from '../time';
import { hasHours, openSpans, windowSpans } from './hours';

export const audienceOf = ({ audience, cost }: Pick<OfferRow, 'audience' | 'cost'>): OfferAudience => audience ?? (cost > 0 ? { type: 'points' } : { type: 'every_tap' });
export const keepOf = ({ keep }: { keep?: OfferKeep }): OfferKeep => keep ?? 'short';

/** Taps of one person in one venue, without the team trying its own stand. */
export const visitsOf = (ctx: Ctx, venueId: Id, personId: Id): number =>
  ctx.db.by('taps', 'personId', personId).filter((tap) => tap.venueId === venueId && !tap.test).length;

/** The moment a day at work ends. */
const dayEnd = (venue: VenueRow, now: number): number => instant(addDays(workDayOf(now, venue.timezone), 1), DAY_STARTS, venue.timezone);

/** When a coupon taken now runs out. */
export function claimUntil(venue: VenueRow, offer: Pick<OfferRow, 'keep' | 'validTo'>, now: number): number {
  const keep = keepOf(offer);
  const short = now + COUPON.minutes * MINUTE;
  let end = keep === 'week' ? now + COUPON.weekDays * DAY : short;
  if (keep === 'today') {
    const night = dayEnd(venue, now);
    const last = hasHours(venue) ? openSpans(venue, addDays(dateOf(now, venue.timezone), -1), 3).filter((span) => span.end > now && span.start < night).at(-1) : undefined;
    // Open around the clock: there is no closing time, so the day ends when the next one begins.
    end = Math.max(short, last && last.end - now <= DAY ? last.end : night);
  }
  return offer.validTo === null ? end : Math.min(end, ms(offer.validTo));
}

/** Is there a moment between the two in which the venue is open and the window of the offer is on? */
export function usableBetween(venue: VenueRow, window: OfferWindow | null, from: number, to: number): boolean {
  const all = [{ start: from, end: to }];
  const windows = window ? windowSpans(window, from, venue.timezone, 10) : all;
  const open = hasHours(venue) ? openSpans(venue, addDays(dateOf(from, venue.timezone), -1), 10) : all;
  return windows.some((w) => open.some((o) => Math.max(w.start, o.start, from) < Math.min(w.end, o.end, to)));
}
export const windowOn = (venue: VenueRow, window: OfferWindow, at: number): boolean =>
  windowSpans(window, at, venue.timezone, 2).some(({ start, end }) => start <= at && at < end);

/** Does this guest belong to the people the offer is for? One coupon per tap. */
export function audienceBlock(ctx: Ctx, venue: VenueRow, offer: OfferRow, personId: Id): 'tap' | 'first_only' | 'visits' | null {
  const audience = audienceOf(offer);
  if (audience.type === 'points') return null;
  const last = ctx.db.by('taps', 'personId', personId).reduce((at, tap) => (tap.venueId === venue.id && tap.at > at ? tap.at : at), '');
  const fresh = last > iso(ctx.now - TAP.againAfterHours * HOUR);
  const visits = visitsOf(ctx, venue.id, personId);
  if (audience.type === 'first_tap' && (visits > 1 || (visits === 1 && !fresh))) return 'first_only';
  // „Stuknij” helps only when the next tap would be the one.
  if (audience.type === 'visits' && visits + (fresh ? 0 : 1) < audience.from) return 'visits';
  if (!fresh) return 'tap';
  const took = ctx.db.by('claims', 'personId', personId).some((claim) => claim.offerId === offer.id && claim.status === 'used' && claim.createdAt >= last);
  return took ? (audience.type === 'first_tap' ? 'first_only' : 'tap') : null;
}

/** A coupon that waits may be shown at a wrong hour. A short one was taken at the right one. `null` = it works now. */
export function notNow(venue: VenueRow, claim: ClaimRow, now: number, grace = 0): { at: string | null } | null {
  const { window } = claim;
  if (!window || keepOf(claim) === 'short' || windowOn(venue, window, now) || (grace > 0 && windowOn(venue, window, now - grace))) return null;
  const next = windowSpans(window, now, venue.timezone, 10).find(({ start }) => start > now && start < ms(claim.expiresAt));
  return { at: next ? iso(next.start) : null };
}
