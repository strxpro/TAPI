import type { Fog, TapPreview, TapResult, Visit } from '../../contract';
import { ApiError, cleanCode } from '../../contract';
import { LIMITS, POINTS, TAP, fogCell } from '../../../config/business';
import { Check, WrongCode, ensureBelow, forUsers, newId, newest, notAllowed, notFound, overLimit, fail, page, type Ctx, type Handlers, type UserCtx } from '../context';
import type { StandRow, TapRow, VenueRow } from '../schema';
import { HOUR, MINUTE, iso, ms } from '../time';
import { notify } from '../rules/notify';
import { balanceOf, earnedBy, isIn, levelFor, memberOf, streakBonus, streakOf, visitsOf } from '../rules/people';
import { TAP_WINDOW, distanceM, firstOffer, isPublic, nextTapAt, offerView, publicVenues, refById, tapHours, venueCard } from '../rules/venues';
import { doubleOf } from '../rules/daily';
import { openState } from '../rules/hours';
import { checkTown } from '../towns';

export const WRONG_CODES = 'wrong_code';

/** Stand, friend, room and team codes share one counter: ten mistakes in an hour. */
export function guardCodes(ctx: UserCtx): void {
  ensureBelow(ctx, ctx.me.id, WRONG_CODES, HOUR, 'code_attempts', LIMITS.wrongCodesPerHour);
}
export function wrongCode(ctx: UserCtx): never {
  throw new WrongCode(ctx.me.id, WRONG_CODES, new ApiError('not_found', {}));
}

function findStand(ctx: Ctx, code: string): { stand: StandRow; venue: VenueRow } | null {
  const stand = ctx.db.by('stands', 'code', cleanCode(String(code)))[0];
  const venue = stand?.active ? ctx.db.get('venues', stand.venueId) : undefined;
  return stand && venue && venue.removedAt === null ? { stand, venue } : null;
}

function result(ctx: UserCtx, tap: TapRow, repeated: boolean): TapResult {
  const venue = ctx.db.get('venues', tap.venueId) ?? notFound();
  const offer = isPublic(venue) ? firstOffer(ctx, venue) : null;
  return {
    id: tap.id, at: tap.at, venue: venueCard(ctx, venue), parts: tap.parts, earned: tap.earned, balance: balanceOf(ctx, ctx.me.id),
    level: levelFor(earnedBy(ctx, ctx.me.id)), levelUp: tap.levelUp, streak: streakOf(visitsOf(ctx, ctx.me.id), ctx.now), visitNo: tap.visitNo,
    fog: { cell: tap.cell, isNew: tap.cellIsNew }, offer: offer ? offerView(ctx, venue, offer) : null, test: tap.test, repeated,
  };
}

/** What a tap gives now, piece by piece. */
function pointsFor(ctx: Ctx, venue: VenueRow): TapResult['parts'] {
  const visits = ctx.me ? visitsOf(ctx, ctx.me.id) : [];
  const parts: TapResult['parts'] = [{ reason: 'visit', points: POINTS.visit }];
  if (!visits.some((tap) => tap.venueId === venue.id)) parts.push({ reason: 'first_visit', points: POINTS.firstVisit });
  const bonus = streakBonus(streakOf(visits, ctx.now));
  if (bonus) parts.push({ reason: 'streak', points: bonus });
  const double = doubleOf(ctx);
  if (double) parts.push({ reason: 'daily', points: double.points });
  return parts;
}
const total = (parts: TapResult['parts']): number => parts.reduce((sum, { points }) => sum + points, 0);
/** The surprise of the day raises the balance and not the level. */
const forLevel = (parts: TapResult['parts']): number => total(parts.filter(({ reason }) => reason !== 'daily'));

export const tap: Handlers = {
  'tap.preview'(ctx, { code }): TapPreview {
    const found = findStand(ctx, code) ?? notFound();
    const { venue } = found;
    const team = memberOf(ctx, venue.id, ctx.me?.id) !== undefined;
    if (!team && !isPublic(venue)) return notAllowed('off');
    const offer = isPublic(venue) ? firstOffer(ctx, venue) : null;
    const next = nextTapAt(ctx, venue);
    return {
      venue: venueCard(ctx, venue),
      offer: offer ? offerView(ctx, venue, offer) : null,
      points: team ? 0 : total(pointsFor(ctx, venue)),
      nextTapAt: next === null ? null : iso(next),
    };
  },

  ...forUsers({
    'tap.checkIn'(ctx, { code, at }) {
      const check = new Check();
      check.text('code', code, 80, { required: true });
      if (at) {
        const ok = [at.lat, at.lng, at.accuracyM].every((value) => typeof value === 'number' && Number.isFinite(value)) && at.accuracyM >= 0;
        if (!ok) check.add('at', 'format');
      }
      check.done();

      guardCodes(ctx);
      const found = findStand(ctx, code);
      if (!found) return wrongCode(ctx);
      const { stand, venue } = found;
      const all = ctx.db.by('taps', 'personId', ctx.me.id);
      const here = all.filter((row) => row.venueId === venue.id).sort(newest((row) => row.at));
      const last = here[0];
      if (last && ms(last.at) + TAP.repeatMinutes * MINUTE > ctx.now) return result(ctx, last, true);

      const team = memberOf(ctx, venue.id, ctx.me.id) !== undefined;
      if (!team) {
        if (!isPublic(venue)) return notAllowed('off');
        if (last && ms(last.at) + TAP_WINDOW > ctx.now) return fail('too_soon', { nextAt: iso(ms(last.at) + TAP_WINDOW) });
        const today = all.filter((row) => !row.test && row.at > iso(ctx.now - TAP_WINDOW)).sort((a, b) => (a.at < b.at ? -1 : 1));
        const oldest = today[today.length - TAP.maxPerDay];
        if (oldest) return overLimit('taps', TAP.maxPerDay, iso(ms(oldest.at) + TAP_WINDOW));
        if (!tapHours(ctx, venue)) return fail('closed', { opensAt: openState(venue, ctx.now).opensAt });
      }
      if (at && distanceM(at, venue) > TAP.maxDistanceM + Math.min(at.accuracyM, TAP.maxAccuracyM)) return notAllowed('too_far');

      const parts = team ? [] : pointsFor(ctx, venue);
      const earned = total(parts);
      const double = parts.some(({ reason }) => reason === 'daily') ? doubleOf(ctx) : null;
      if (double) ctx.db.patch('daily', double.id, { usedAt: ctx.at });
      const before = levelFor(earnedBy(ctx, ctx.me.id));
      const cell = fogCell(venue.lat, venue.lng);
      const row = ctx.db.put('taps', {
        id: newId(ctx), personId: ctx.me.id, venueId: venue.id, at: ctx.at, test: team, earned, parts, visitNo: here.length + 1, cell,
        cellIsNew: !all.some((one) => one.cell === cell), levelUp: levelFor(before.earned + forLevel(parts)).level > before.level,
      });
      for (const { reason, points } of parts) {
        ctx.db.put('ledger', { id: newId(ctx), personId: ctx.me.id, at: ctx.at, points, reason, venueId: venue.id, note: null });
      }
      if (row.cellIsNew && !team) {
        notify(ctx, { to: ctx.me.id, kind: 'quarter_uncovered', link: { to: 'points' }, vars: { venue: venue.name, text: String(new Set([...all.map((one) => one.cell), cell]).size) } });
      }
      ctx.db.patch('stands', stand.id, { lastTapAt: ctx.at });
      const order = stand.orderId === null ? undefined : ctx.db.get('standOrders', stand.orderId);
      // The first tap proves that the parcel has arrived.
      if (order?.status === 'shipped') ctx.db.patch('standOrders', order.id, { status: 'delivered', updatedAt: ctx.at });
      return result(ctx, row, false);
    },

    'tap.history'(ctx, args) {
      const rows = ctx.db.by('taps', 'personId', ctx.me.id).filter((row) => args.venueId === undefined || row.venueId === args.venueId).sort(newest((row) => row.at));
      return page(rows, args, (row) => row.id, (row): Visit => ({
        id: row.id, at: row.at, venue: refById(ctx, row.venueId) ?? notFound(), earned: row.earned, visitNo: row.visitNo,
      }));
    },

    'tap.fog'(ctx, args): Fog {
      const check = new Check();
      const town = checkTown(check, args.town);
      check.done();
      const taps = ctx.db.by('taps', 'personId', ctx.me.id).filter(({ venueId }) => isIn(ctx, venueId, town));
      const cells = new Set(taps.map((row) => row.cell));
      const places = new Map<string, Fog['places'][number]>();
      for (const row of taps) {
        const venue = ctx.db.get('venues', row.venueId);
        if (!venue || venue.removedAt !== null) continue;
        const known = places.get(venue.id);
        places.set(venue.id, {
          venueId: venue.id, lat: venue.lat, lng: venue.lng, visits: (known?.visits ?? 0) + 1,
          lastAt: known && known.lastAt > row.at ? known.lastAt : row.at,
        });
      }
      const withVenues = new Set([...publicVenues(ctx, town).map((venue) => fogCell(venue.lat, venue.lng)), ...cells]);
      return { cells: [...cells], places: [...places.values()], total: withVenues.size };
    },

    'points.get'(ctx) {
      const visits = visitsOf(ctx, ctx.me.id);
      return {
        balance: balanceOf(ctx, ctx.me.id), level: levelFor(earnedBy(ctx, ctx.me.id)), streak: streakOf(visits, ctx.now), visits: visits.length,
        places: new Set(visits.map((row) => row.venueId)).size,
      };
    },
    'points.ledger'(ctx, args) {
      const rows = [...ctx.db.by('ledger', 'personId', ctx.me.id)].sort(newest((row) => row.at));
      return page(rows, args, (row) => row.id, (row) => ({
        id: row.id, at: row.at, points: row.points, reason: row.reason, venue: row.venueId === null ? null : refById(ctx, row.venueId), note: row.note,
      }));
    },
  }),
};
