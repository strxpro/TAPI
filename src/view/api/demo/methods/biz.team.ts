/** People, stands, the plan and which messages ring. */
import type { Stand, TeamInvite, TeamMember } from '../../contract';
import { LIMITS, TRIAL } from '../../../config/business';
import {
  Check, count, ensureBelow, fail, forUsers, newCode, newId, newest, notAllowed, notFound, overLimit, type Ctx, type Handlers,
} from '../context';
import type { MemberRow, StandOrderRow, StandRow, TeamInviteRow } from '../schema';
import { DAY, iso } from '../time';
import { bizPrefsOf } from '../rules/notify';
import { needFlag, personView } from '../rules/people';
import { limitsOf } from '../rules/venues';
import { enqueue } from './reviews';
import { standCode } from './venues';
import {
  activeMembers, auditVenue, closeMatters, dropStands, givePlan, lastTapOf, openInvites, orderView, planState, priceOf, teamSize, venueOf,
} from './biz.shared';
import { checkInvoice } from './biz.orders';

const ROLES = ['owner', 'staff'];

function memberView(ctx: Ctx, row: MemberRow): TeamMember {
  const person = ctx.db.get('people', row.personId);
  return { id: row.id, person: person ? personView(person) : { id: row.personId, name: '', avatar: null }, role: row.role, me: row.personId === ctx.me?.id, since: row.since };
}
const inviteView = ({ id, code, role, expiresAt }: TeamInviteRow): TeamInvite => ({ id, code, role, expiresAt });
const standView = ({ id, type, code, active, lastTapAt }: StandRow): Stand => ({ id, type, code, active, lastTapAt });
export function standsView(ctx: Ctx, venueId: string): Stand[] {
  const stands = ctx.db.by('stands', 'venueId', venueId);
  // The sample history does not say which stand was tapped. When there is only one, it was that one.
  const last = stands.length === 1 ? lastTapOf(ctx, venueId) : null;
  return stands.map((stand) => ({ ...standView(stand), lastTapAt: stand.lastTapAt ?? (stand.demo ? last : null) }));
}

const isLastOwner = (ctx: Ctx, row: MemberRow): boolean =>
  row.role === 'owner' && !activeMembers(ctx, row.venueId).some((other) => other.id !== row.id && other.role === 'owner');

const orderRow = (ctx: Ctx, venueId: string, id: string): StandOrderRow => {
  const row = ctx.db.get('standOrders', id);
  return row?.venueId === venueId ? row : notFound();
};

export const team: Handlers = forUsers({
  'biz.team.list': (ctx, { venueId }) => ({
    members: activeMembers(ctx, venueId).sort((a, b) => (a.since < b.since ? -1 : 1)).map((row) => memberView(ctx, row)),
    invites: openInvites(ctx, venueId).sort(newest((row) => row.createdAt)).map(inviteView),
  }),
  'biz.team.invite'(ctx, { venueId, role }) {
    const venue = venueOf(ctx, { venueId });
    const check = new Check();
    check.oneOf('role', role, ROLES);
    check.done();
    const max = limitsOf(ctx, venue).team;
    if (teamSize(ctx, venue.id) >= max) return overLimit('team', max);
    return inviteView(ctx.db.put('teamInvites', {
      id: newId(ctx), venueId: venue.id, code: newCode(ctx, 8, (code) => ctx.db.by('teamInvites', 'code', code).length > 0), role,
      createdAt: ctx.at, expiresAt: iso(ctx.now + LIMITS.teamInviteDays * DAY), usedAt: null,
    }));
  },
  'biz.team.cancelInvite'(ctx, { venueId, inviteId }) {
    if (ctx.db.get('teamInvites', inviteId)?.venueId === venueId) ctx.db.remove('teamInvites', inviteId);
    return { ok: true };
  },
  'biz.team.setRole'(ctx, { venueId, memberId, role }) {
    const row = ctx.db.get('members', memberId);
    if (!row || row.venueId !== venueId || row.access !== 'active') return notFound();
    const check = new Check();
    check.oneOf('role', role, ROLES);
    check.done();
    if (row.role === role) return memberView(ctx, row);
    if (isLastOwner(ctx, row)) return fail('conflict', { reason: 'last_one', id: row.id });
    return memberView(ctx, ctx.db.patch('members', row.id, { role }));
  },
  'biz.team.remove'(ctx, { venueId, memberId }) {
    const row = ctx.db.get('members', memberId);
    if (row && row.personId !== ctx.me.id && ctx.role !== 'owner') return notAllowed('role');
    if (!row || row.venueId !== venueId || row.access !== 'active') return { ok: true };
    if (isLastOwner(ctx, row)) return fail('conflict', { reason: 'last_one', id: row.id });
    ctx.db.remove('members', row.id);
    return { ok: true };
  },

  'biz.stands.list': (ctx, { venueId }) => ({
    stands: standsView(ctx, venueId),
    orders: [...ctx.db.by('standOrders', 'venueId', venueId)].sort(newest((row) => row.createdAt)).map(orderView),
  }),
  'biz.stands.cancelOrder'(ctx, { venueId, orderId }) {
    const row = orderRow(ctx, venueId, orderId);
    if (row.status === 'cancelled') return orderView(row);
    if (row.status !== 'requested' && row.status !== 'accepted') return notAllowed('state');
    dropStands(ctx, row.id);
    closeMatters(ctx, row.id, ['stand_order']);
    return orderView(ctx.db.patch('standOrders', row.id, { status: 'cancelled', updatedAt: ctx.at }));
  },
  'biz.stands.replaceCode'(ctx, { venueId, standId }) {
    const stand = ctx.db.get('stands', standId);
    if (stand?.venueId !== venueId) return notFound();
    // The code of ours is printed on it and written into its chip.
    if (stand.type !== 'qr') return notAllowed('state');
    ensureBelow(ctx, venueId, 'stand_code', DAY, 'requests', LIMITS.standCodeChangesPerDay);
    count(ctx, venueId, 'stand_code');
    return standView(ctx.db.patch('stands', stand.id, { code: standCode(ctx), lastTapAt: null }));
  },

  'biz.plan.get': (ctx, { venueId }) => planState(ctx, venueOf(ctx, { venueId })),
  'biz.plan.startTrial'(ctx, { venueId }) {
    const venue = venueOf(ctx, { venueId });
    if (venue.trialUsedAt !== null) return fail('conflict', { reason: 'trial_used', id: null });
    if (venue.status !== 'verified' || planState(ctx, venue).plan !== 'base') return notAllowed('state');
    givePlan(ctx, venue, { plan: TRIAL.plan, by: 'trial', until: iso(ctx.now + TRIAL.days * DAY), monthGrosze: 0 });
    auditVenue(ctx, 'biz.plan.startTrial', venue);
    return planState(ctx, ctx.db.patch('venues', venue.id, { trialUsedAt: ctx.at }));
  },
  'biz.plan.request'(ctx, { venueId, plan, period, invoice }) {
    const venue = venueOf(ctx, { venueId });
    const check = new Check();
    check.oneOf('plan', plan, ['pro', 'vip']);
    check.oneOf('period', period, ['month', 'year']);
    const data = checkInvoice(check, invoice);
    check.done();
    if (plan === 'vip') needFlag(ctx, 'vip');
    const priceGrosze = priceOf(ctx, venue, plan, period);
    if (priceGrosze === null) return fail('invalid', { fields: { period: 'unknown' } });
    const open = ctx.db.by('billing', 'venueId', venue.id).find(({ status }) => status === 'open');
    if (open) return fail('conflict', { reason: 'already_open', id: open.id });
    const row = ctx.db.put('billing', { id: newId(ctx), venueId: venue.id, plan, period, priceGrosze, invoice: data, status: 'open', createdAt: ctx.at, reason: null });
    enqueue(ctx, 'billing', row.id);
    return planState(ctx, ctx.db.patch('venues', venue.id, { invoice: data }));
  },
  'biz.plan.cancelRequest'(ctx, { venueId, requestId }) {
    const venue = venueOf(ctx, { venueId });
    const row = ctx.db.get('billing', requestId);
    if (row?.venueId !== venue.id) return notFound();
    if (row.status === 'accepted' || row.status === 'rejected') return notAllowed('state');
    if (row.status === 'open') {
      ctx.db.patch('billing', row.id, { status: 'cancelled' });
      closeMatters(ctx, row.id, ['billing']);
    }
    return planState(ctx, venue);
  },

  'biz.notify.get': (ctx, { venueId }) => bizPrefsOf(mine(ctx, venueId)),
  'biz.notify.set'(ctx, { venueId: _venue, ...sent }) {
    const row = mine(ctx, _venue);
    const old = bizPrefsOf(row);
    const next = { ...old };
    const check = new Check();
    for (const key of Object.keys(old) as (keyof typeof old)[]) {
      const value = sent[key];
      if (value === undefined) continue;
      check.oneOf(key, value, [true, false]);
      next[key] = value;
    }
    check.done();
    // Whoever switches taps on hears about the next one, not about the whole day so far.
    return bizPrefsOf(ctx.db.patch('members', row.id, { notify: next, ...(next.taps && !old.taps ? { toldTapsAt: ctx.at } : {}) }));
  },
});

const mine = (ctx: Ctx, venueId: string): MemberRow => activeMembers(ctx, venueId).find((row) => row.personId === ctx.me?.id) ?? notAllowed('role');
