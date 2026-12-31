/** Small rules used by every part of the venue's side. */
import type { AuditEntry, HoursRange, L10n, NewPhoto, Period, Photo, PlanState, UploadPurpose, WeekHours } from '../../contract';
import { PRICES, findAlcohol } from '../../../config/business';
import { fail, newId, newest, notFound, type Check, type Ctx, type UserCtx } from '../context';
import type { BillingRow, StandOrderRow, TapRow, VenueRow } from '../schema';
import { DAY, addDays, instant, iso, minutesOf, toLocal } from '../time';
import { attachPhoto } from '../rules/files';
import { eventEnd, holdsPlace, isLiveStory, limitsOf, planOf } from '../rules/venues';

/** The engine has already checked who asks. */
export const venueOf = (ctx: Ctx, args: { venueId: string }): VenueRow => ctx.db.get('venues', args.venueId) ?? notFound();

/* ─── the log ─── */

/** Nothing is ever taken out of the log. */
export function audit(ctx: Ctx, action: string, target: AuditEntry['target'], note: string | null = null): void {
  ctx.db.put('audit', { id: newId(ctx), at: ctx.at, actor: ctx.me?.name || 'TAPI', action, target, note: note || null });
}
export const auditVenue = (ctx: Ctx, action: string, venue: VenueRow, note: string | null = null): void =>
  audit(ctx, action, { type: 'venue', id: venue.id, label: venue.name }, note);

/* ─── words ─── */

/** Refuses a promotion of alcohol and says where it stands. */
export function refuseAlcohol(texts: Record<string, L10n | string>): void {
  for (const [field, text] of Object.entries(texts)) {
    const parts: [string, string][] = typeof text === 'string' ? [[field, text]] : [[`${field}.pl`, text.pl], [`${field}.en`, text.en], [`${field}.it`, text.it]];
    for (const [name, value] of parts) {
      const words = findAlcohol(value);
      if (words.length) fail('alcohol', { field: name, words });
    }
  }
}

/** `null` = nothing given. Only `https://`, and only to the given hosts when there are any. */
export function checkLink(check: Check, field: string, value: unknown, hosts: readonly string[] = []): string | null {
  const text = check.text(field, value, 500);
  if (!text) return null;
  try {
    const { protocol, hostname } = new URL(text);
    if (protocol !== 'https:' || !hostname.includes('.') || (hosts.length && !hosts.some((host) => hostname === host || hostname.endsWith(`.${host}`)))) check.add(field, 'format');
  } catch {
    check.add(field, 'format');
  }
  return text;
}

/** Ranges of one day may touch but not overlap; only the last one may run into the next day. */
export function checkOverlaps(check: Check, field: string, ranges: readonly HoursRange[]): void {
  ranges.forEach(({ open, close }, i) => {
    const next = ranges[i + 1];
    if (next && (minutesOf(close) <= minutesOf(open) || minutesOf(close) > minutesOf(next.open))) check.add(field, 'format');
  });
}
export const checkWeekOverlaps = (check: Check, field: string, week: WeekHours): void => {
  for (const day of [1, 2, 3, 4, 5, 6, 7] as const) checkOverlaps(check, `${field}.${day}`, week[day]);
};

/** `undefined` = leave what is there, `null` = take it away. */
export const newPhoto = (ctx: UserCtx, field: string, sent: NewPhoto | null | undefined, purpose: UploadPurpose, old: Photo | null): Photo | null =>
  sent === undefined || (sent !== null && sent.ref === old?.ref) ? old : sent === null ? null : attachPhoto(ctx, field, sent, purpose);

/* ─── visits ─── */

/** Without the team trying its own stand. */
export const tapsOf = (ctx: Ctx, venueId: string): TapRow[] => ctx.db.by('taps', 'venueId', venueId).filter((tap) => !tap.test);
export const lastTapOf = (ctx: Ctx, venueId: string): string | null =>
  tapsOf(ctx, venueId).reduce<string | null>((last, { at }) => (last === null || at > last ? at : last), null);

/** People whose account is gone are known only by their first visit. */
export function guestsIn(taps: readonly TapRow[]): { unique: number; new: number; returning: number } {
  const known = new Set(taps.flatMap(({ personId }) => personId ?? []));
  const gone = taps.filter(({ personId, visitNo }) => personId === null && visitNo === 1).length;
  const fresh = new Set(taps.flatMap(({ personId, visitNo }) => (personId !== null && visitNo === 1 ? personId : []))).size + gone;
  const unique = known.size + gone;
  return { unique, new: fresh, returning: unique - fresh };
}

/* ─── plan and money ─── */

/** The same day some months later, or the last day of a shorter month. */
export function addMonths(at: number, months: number, zone?: string): number {
  const { date, time } = toLocal(at, zone);
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  const first = new Date(Date.UTC(year, month - 1 + months, 1)).toISOString().slice(0, 10);
  const last = Number(addDays(new Date(Date.UTC(year, month + months, 1)).toISOString().slice(0, 10), -1).slice(8));
  return instant(addDays(first, Math.min(day, last) - 1), time, zone);
}

export const founderPlaces = (ctx: Ctx): number =>
  Math.max(0, PRICES.founder.places - ctx.db.all('venues').filter(({ founderUntil }) => founderUntil !== null).length);
/** What this venue would pay for a month of PRO today. */
export function proMonth(ctx: Ctx, venue: VenueRow): number {
  const cheaper = venue.founderUntil === null ? founderPlaces(ctx) > 0 : venue.founderUntil > ctx.at;
  return cheaper ? PRICES.founder.month : PRICES.pro.month;
}
/** `null` = this plan is not sold for this period. */
export const priceOf = (ctx: Ctx, venue: VenueRow, plan: 'pro' | 'vip', period: Period): number | null =>
  period === 'year' ? PRICES[plan].year : plan === 'pro' ? proMonth(ctx, venue) : PRICES.vip.month;

/** From this moment the venue has this plan. The history closes the old period and opens the new one. */
export function givePlan(ctx: Ctx, venue: VenueRow, next: { plan: 'base' } | { plan: 'pro' | 'vip'; by: 'trial' | 'paid'; until: string; monthGrosze: number }): VenueRow {
  for (const span of ctx.db.by('planSpans', 'venueId', venue.id)) {
    if (span.endedAt === null && span.until > ctx.at) ctx.db.patch('planSpans', span.id, { endedAt: ctx.at });
  }
  if (next.plan === 'base') return ctx.db.patch('venues', venue.id, { plan: 'base', planBy: null, planUntil: null, monthGrosze: 0 });
  const { plan, by, until, monthGrosze } = next;
  ctx.db.put('planSpans', { id: newId(ctx), venueId: venue.id, plan, by, monthGrosze, from: ctx.at, until, endedAt: null });
  const founder = by === 'paid' && plan === 'pro' && monthGrosze === PRICES.founder.month && venue.founderUntil === null && founderPlaces(ctx) > 0;
  return ctx.db.patch('venues', venue.id, {
    plan, planBy: by, planUntil: until, monthGrosze, renew: true, ...(founder ? { founderUntil: iso(addMonths(ctx.now, PRICES.founder.months, venue.timezone)) } : {}),
  });
}

export const openInvites = (ctx: Ctx, venueId: string) => ctx.db.by('teamInvites', 'venueId', venueId).filter((row) => row.usedAt === null && row.expiresAt > ctx.at);
export const activeMembers = (ctx: Ctx, venueId: string) => ctx.db.by('members', 'venueId', venueId).filter((row) => row.access === 'active');
export const teamSize = (ctx: Ctx, venueId: string): number => activeMembers(ctx, venueId).length + openInvites(ctx, venueId).length;

export const activeOffers = (ctx: Ctx, venueId: string) => ctx.db.by('offers', 'venueId', venueId).filter((offer) => holdsPlace(ctx, offer));
export const storiesNow = (ctx: Ctx, venueId: string) => ctx.db.by('stories', 'venueId', venueId).filter((story) => isLiveStory(ctx, story));
export const eventsAhead = (ctx: Ctx, venueId: string) =>
  ctx.db.by('events', 'venueId', venueId).filter((event) => event.removedAt === null && !event.cancelled && eventEnd(event) > ctx.now);

const REFUSAL_SHOWN_DAYS = 30;
export const billingView = ({ id, plan, period, priceGrosze, invoice, status, createdAt, reason }: BillingRow) =>
  ({ id, plan, period, priceGrosze, invoice, status, createdAt, reason });

export function planState(ctx: Ctx, venue: VenueRow): PlanState {
  const plan = planOf(ctx, venue);
  const free = plan === 'base';
  const requests = [...ctx.db.by('billing', 'venueId', venue.id)].sort(newest((row) => row.createdAt));
  // A refusal stays on the screen for a while, together with its reason.
  const request = requests.find(({ status }) => status === 'open')
    ?? requests.slice(0, 1).find(({ status, createdAt }) => status === 'rejected' && createdAt > iso(ctx.now - REFUSAL_SHOWN_DAYS * DAY));
  return {
    plan,
    by: free ? 'free' : (venue.planBy ?? 'paid'),
    until: free ? null : venue.planUntil,
    since: free ? null : (ctx.db.by('planSpans', 'venueId', venue.id).find(({ from, until, endedAt }) => endedAt === null && from <= ctx.at && until > ctx.at)?.from ?? null),
    renew: free || venue.renew !== false,
    trialAvailable: venue.trialUsedAt === null && venue.status === 'verified' && free,
    proMonthGrosze: proMonth(ctx, venue),
    founderPlaces: founderPlaces(ctx),
    limits: limitsOf(ctx, venue),
    used: {
      activeOffers: activeOffers(ctx, venue.id).length,
      liveStories: storiesNow(ctx, venue.id).length,
      upcomingEvents: eventsAhead(ctx, venue.id).length,
      photos: venue.photos.length,
      team: teamSize(ctx, venue.id),
    },
    request: request ? billingView(request) : null,
  };
}

/* ─── stands ─── */

export const orderView = ({ venueId: _venue, demo: _demo, ...order }: StandOrderRow) =>
  ({ ...order, kind: order.kind ?? 'stand', stickers: order.stickers ?? 0, discountGrosze: order.discountGrosze ?? 0, plan: order.plan ?? 'base' });
/** Stands of an order that was called off never worked. */
export function dropStands(ctx: Ctx, orderId: string): void {
  for (const stand of ctx.db.by('stands', 'orderId', orderId)) ctx.db.remove('stands', stand.id);
}

/** The matter is settled without the admin, or in another place of the panel. */
export function closeMatters(ctx: Ctx, refId: string, kinds: readonly string[]): void {
  for (const row of ctx.db.by('queue', 'refId', refId)) {
    if (row.open && kinds.includes(row.kind)) ctx.db.patch('queue', row.id, { open: false, closedAt: ctx.at });
  }
}
