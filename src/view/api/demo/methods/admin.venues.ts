/** Venues and people as the admin sees them. */
import type { AdminPerson, AdminPersonRow, AdminVenue, AdminVenueRow, AuditEntry, Id } from '../../contract';
import { LIMITS, TEXT, VENUE_KINDS } from '../../../config/business';
import {
  Check, count, ensureBelow, fail, forUsers, newId, newest, notAllowed, page, plain, signed, type Ctx, type Handlers,
} from '../context';
import type { AuditRow, PersonRow, VenueRow } from '../schema';
import { DAY, isIso, iso, ms } from '../time';
import { EMPTY_WEEK } from '../rules/hours';
import { notify, shortDate } from '../rules/notify';
import { balanceOf, earnedBy, levelFor } from '../rules/people';
import { bizVenue, bizVenueRef, planOf, venueRef } from '../rules/venues';
import { townHere } from '../towns';
import {
  blockPerson, maskedPerson, noteOf, ownersOf, personRow, personTarget, postNow, postOwners, restoreVenue, statementOf, suspendVenue, venueRow,
} from './admin.shared';
import { audit, auditVenue, closeMatters, givePlan, lastTapOf, planState, tapsOf } from './biz.shared';
import { standsView } from './biz.team';
import { checkPin, duplicateOf, newVenue } from './venues';

export const auditView = ({ demo: _demo, ...row }: AuditRow): AuditEntry => row;
const historyOf = (ctx: Ctx, id: Id): AuditEntry[] =>
  ctx.db.all('audit').filter((row) => row.target.id === id).sort(newest((row) => row.at)).slice(0, 20).map(auditView);

export const isQuiet = (ctx: Ctx, venue: VenueRow): boolean => {
  if (venue.status !== 'verified' || planOf(ctx, venue) === 'base') return false;
  const last = lastTapOf(ctx, venue.id) ?? venue.publicSince ?? venue.createdAt;
  return ms(last) < ctx.now - LIMITS.quietVenueDays * DAY;
};

function venueLine(ctx: Ctx, venue: VenueRow): AdminVenueRow {
  const month = iso(ctx.now - 30 * DAY);
  const plan = planOf(ctx, venue);
  return {
    ...venueRef(venue), status: venue.status, hidden: venue.hidden, plan, planBy: plan === 'base' ? 'free' : (venue.planBy ?? 'paid'),
    planUntil: plan === 'base' ? null : venue.planUntil, planRenew: plan === 'base' || venue.renew !== false,
    hasOwner: ownersOf(ctx, venue.id).length > 0, taps30: tapsOf(ctx, venue.id).filter(({ at }) => at > month).length, lastTapAt: lastTapOf(ctx, venue.id),
    town: townHere(venue), checkedOn: venue.listing?.checkedOn ?? null,
  };
}
/** The trial or the paid period is over within a week. */
const endsSoon = (ctx: Ctx, venue: VenueRow): boolean => planOf(ctx, venue) !== 'base' && venue.planUntil !== null && ms(venue.planUntil) <= ctx.now + 7 * DAY;
export { venueView as adminVenueView };
function venueView(ctx: Ctx, id: Id): AdminVenue {
  const venue = venueRow(ctx, id);
  return {
    venue: bizVenue(ctx, venue, 'owner'), plan: planState(ctx, venue),
    owners: ownersOf(ctx, venue.id).flatMap(({ personId }) => {
      const person = ctx.db.get('people', personId);
      return person ? [maskedPerson(person)] : [];
    }),
    stands: standsView(ctx, venue.id), history: historyOf(ctx, venue.id),
  };
}

const membershipsOf = (ctx: Ctx, personId: Id) =>
  ctx.db.by('members', 'personId', personId).flatMap((row) => {
    const venue = ctx.db.get('venues', row.venueId);
    return venue && venue.removedAt === null ? [{ row, venue }] : [];
  });
const personLine = (ctx: Ctx, person: PersonRow): AdminPersonRow => ({
  ...maskedPerson(person), createdAt: person.createdAt, lastSeenAt: person.lastSeenAt, isAdmin: person.isAdmin, blocked: person.blocked !== null,
  balance: balanceOf(ctx, person.id), visits: ctx.db.by('taps', 'personId', person.id).filter(({ test }) => !test).length,
  venues: membershipsOf(ctx, person.id).filter(({ row }) => row.access === 'active').length,
});

/** Things written or done by this person that somebody reported. */
function reportsAgainst(ctx: Ctx, personId: Id): number {
  const { db } = ctx;
  return db.all('reports').filter(({ target, targetId }) => {
    if (target === 'person') return targetId === personId;
    if (target === 'review') return db.get('reviews', targetId)?.personId === personId;
    if (target === 'room_message') return db.get('roomMessages', targetId)?.personId === personId;
    return target === 'room_photo' && db.get('roomPhotos', targetId)?.personId === personId;
  }).length;
}
const personView = (ctx: Ctx, id: Id): AdminPerson => {
  const person = personRow(ctx, id);
  return {
    ...personLine(ctx, person), statement: person.blocked, level: levelFor(earnedBy(ctx, id)).level,
    // Where a person was is not the admin's business: the venue is left out.
    ledger: [...ctx.db.by('ledger', 'personId', id)].sort(newest((row) => row.at)).slice(0, 20).map(({ id: entry, at, points, reason, note }) => ({ id: entry, at, points, reason, note, venue: null })),
    venueList: membershipsOf(ctx, id).map(({ row, venue }) => bizVenueRef(ctx, venue, row.role, row.access)),
    reportsMade: ctx.db.by('reports', 'personId', id).length, reportsAgainst: reportsAgainst(ctx, id), history: historyOf(ctx, id),
  };
};

const ADJUST_MAX = 10_000;

export const adminVenues: Handlers = forUsers({
  'admin.venues.list'(ctx, args) {
    const words = plain(String(args.q ?? '')).split(/\s+/).filter(Boolean);
    const rows = ctx.db.all('venues')
      .filter((venue) => venue.removedAt === null)
      .filter((venue) => args.status === undefined || venue.status === args.status)
      .filter((venue) => args.plan === undefined || planOf(ctx, venue) === args.plan)
      .filter((venue) => venue.id === args.q || words.every((word) => plain(`${venue.name} ${venue.address}`).includes(word)))
      .filter((venue) => !args.quiet || isQuiet(ctx, venue))
      .filter((venue) => !args.listed || venue.listing)
      .filter((venue) => !args.ending || endsSoon(ctx, venue))
      .sort((a, b) => (args.ending && a.planUntil !== b.planUntil ? ((a.planUntil ?? '') < (b.planUntil ?? '') ? -1 : 1) : args.listed && a.listing?.checkedOn !== b.listing?.checkedOn ? ((a.listing?.checkedOn ?? '') < (b.listing?.checkedOn ?? '') ? -1 : 1) : plain(a.name) === plain(b.name) ? (a.id < b.id ? -1 : 1) : plain(a.name) < plain(b.name) ? -1 : 1));
    return page(rows, args, (row) => row.id, (row) => venueLine(ctx, row));
  },
  'admin.venues.get': (ctx, { venueId }) => venueView(ctx, venueId),
  'admin.venues.create'(ctx, args) {
    const check = new Check();
    const name = check.text('name', args.name, TEXT.venueName, { required: true });
    const address = check.text('address', args.address, TEXT.address, { required: true });
    check.oneOf('kind', args.kind, Object.keys(VENUE_KINDS));
    const town = checkPin(check, args);
    check.done();
    const same = args.notDuplicate ? undefined : duplicateOf(ctx, name, args);
    if (same) return fail('conflict', { reason: 'duplicate_venue', id: same.id });
    const venue = newVenue(ctx, { name, kind: args.kind, address, lat: args.lat, lng: args.lng, phone: null, week: EMPTY_WEEK, status: 'verified', town });
    auditVenue(ctx, 'admin.venues.create', venue);
    return bizVenue(ctx, venue, 'owner');
  },
  'admin.venues.suspend'(ctx, { venueId, reason, text }) {
    const venue = venueRow(ctx, venueId);
    const statement = statementOf(ctx, reason, text);
    if (venue.status === 'suspended') return venueView(ctx, venue.id);
    if (venue.status !== 'verified') return notAllowed('state');
    suspendVenue(ctx, postNow(ctx), venue, statement);
    auditVenue(ctx, 'admin.venues.suspend', venue, statement.text);
    return venueView(ctx, venue.id);
  },
  'admin.venues.restore'(ctx, { venueId }) {
    const venue = venueRow(ctx, venueId);
    if (venue.status === 'verified') return venueView(ctx, venue.id);
    if (venue.status !== 'suspended') return notAllowed('state');
    restoreVenue(ctx, postNow(ctx), venue);
    // The appeal has just been answered.
    closeMatters(ctx, venue.id, ['venue']);
    auditVenue(ctx, 'admin.venues.restore', venue);
    return venueView(ctx, venue.id);
  },
  'admin.venues.setPlan'(ctx, { venueId, plan, until, monthGrosze, note }) {
    const venue = venueRow(ctx, venueId);
    const check = new Check();
    check.oneOf('plan', plan, ['base', 'pro', 'vip']);
    const month = check.int('monthGrosze', monthGrosze, 0, 10_000_000);
    const words = check.text('note', note, TEXT.reason);
    if (plan === 'base') {
      if (until !== null) check.add('until', 'format');
      if (month > 0) check.add('monthGrosze', 'too_big');
    } else if (until === null) check.add('until', 'required');
    else if (!isIso(until)) check.add('until', 'format');
    else if (ms(until) <= ctx.now) check.add('until', 'in_past');
    check.done();
    const same = venue.plan === plan && venue.planUntil === until && venue.monthGrosze === month && (plan === 'base' || venue.planBy === 'paid');
    if (!same) {
      if (plan === 'base' || until === null) givePlan(ctx, venue, { plan: 'base' });
      else {
        givePlan(ctx, venue, { plan, by: 'paid', until, monthGrosze: month });
        for (const request of ctx.db.by('billing', 'venueId', venue.id)) {
          if (request.status !== 'open' || request.plan !== plan) continue;
          ctx.db.patch('billing', request.id, { status: 'accepted' });
          closeMatters(ctx, request.id, ['billing']);
        }
        postOwners(ctx, postNow(ctx), venue, {
          kind: 'biz_plan_active', link: { to: 'biz_plan', venueId: venue.id },
          vars: (locale) => ({ venue: venue.name, plan: plan.toUpperCase(), date: shortDate(ms(until), locale, venue.timezone, ctx.now) }),
        });
      }
      auditVenue(ctx, 'admin.venues.setPlan', venue, [plan.toUpperCase(), words].filter(Boolean).join('. '));
    }
    return venueView(ctx, venue.id);
  },

  'admin.people.list'(ctx, args) {
    if (args.only !== undefined && !['admins', 'blocked', 'owners'].includes(args.only)) return fail('invalid', { fields: { only: 'unknown' } });
    const q = String(args.q ?? '').trim();
    const start = plain(q);
    const rows = ctx.db.all('people')
      // Only what somebody already knows finds a person: no searching through parts of addresses.
      .filter((person) => !q || person.id === q || person.email === q.toLowerCase() || (!q.includes('@') && plain(person.name).startsWith(start)))
      .filter((person) => args.only !== 'admins' || person.isAdmin)
      .filter((person) => args.only !== 'blocked' || person.blocked !== null)
      .filter((person) => args.only !== 'owners' || membershipsOf(ctx, person.id).some(({ row }) => row.access === 'active' && row.role === 'owner'))
      .sort(newest((row) => row.createdAt));
    return page(rows, args, (row) => row.id, (row) => personLine(ctx, row));
  },
  'admin.people.get': (ctx, { personId }) => personView(ctx, personId),
  'admin.people.reveal'(ctx, { personId, reason }) {
    const person = personRow(ctx, personId);
    const note = noteOf('reason', reason);
    ensureBelow(ctx, ctx.me.id, 'reveal', DAY, 'requests', LIMITS.revealsPerDay);
    count(ctx, ctx.me.id, 'reveal');
    audit(ctx, 'admin.people.reveal', personTarget(person), note);
    return { name: person.name, email: person.email };
  },
  'admin.people.adjustPoints'(ctx, { personId, points, reason }) {
    const person = personRow(ctx, personId);
    const check = new Check();
    check.int('points', points, -ADJUST_MAX, ADJUST_MAX);
    if (points === 0) check.add('points', 'required');
    const note = check.text('reason', reason, TEXT.reason, { required: true });
    check.done();
    const have = balanceOf(ctx, person.id);
    if (have + points < 0) return fail('no_points', { need: -points, have });
    ctx.db.put('ledger', { id: newId(ctx), personId: person.id, at: ctx.at, points, reason: 'adjust', venueId: null, note });
    notify(ctx, { to: person.id, kind: 'points_adjusted', link: { to: 'points' }, vars: { points: signed(points), text: note } });
    audit(ctx, 'admin.people.adjustPoints', personTarget(person), `${signed(points)}. ${note}`);
    return personView(ctx, person.id);
  },
  'admin.people.block'(ctx, { personId, reason, text }) {
    const person = personRow(ctx, personId);
    const statement = statementOf(ctx, reason, text);
    if (person.blocked) return personView(ctx, person.id);
    blockPerson(ctx, person, statement);
    audit(ctx, 'admin.people.block', personTarget(person), statement.text);
    return personView(ctx, person.id);
  },
  'admin.people.unblock'(ctx, { personId }) {
    const person = personRow(ctx, personId);
    if (person.blocked) {
      ctx.db.patch('people', person.id, { blocked: null });
      audit(ctx, 'admin.people.unblock', personTarget(person));
    }
    return personView(ctx, person.id);
  },
  'admin.people.setAdmin'(ctx, { personId, isAdmin }) {
    const person = personRow(ctx, personId);
    const check = new Check();
    check.oneOf('isAdmin', isAdmin, [true, false]);
    check.done();
    if (person.isAdmin === isAdmin) return personView(ctx, person.id);
    if (isAdmin && person.blocked) return notAllowed('state');
    if (!isAdmin && !ctx.db.all('people').some((other) => other.isAdmin && other.id !== person.id && !other.blocked)) return fail('conflict', { reason: 'last_one', id: person.id });
    ctx.db.patch('people', person.id, { isAdmin });
    audit(ctx, 'admin.people.setAdmin', personTarget(person), isAdmin ? '+' : '−');
    return personView(ctx, person.id);
  },
});
