/** People, stands, the plan and which messages ring. */
import type { Address, InvoiceData, Stand, StandDesign, TeamInvite, TeamMember } from '../../contract';
import { LIMITS, PRICES, TEXT, TRIAL } from '../../../config/business';
import {
  Check, count, ensureBelow, fail, forUsers, newCode, newId, newest, notAllowed, notFound, overLimit, type Ctx, type Handlers,
} from '../context';
import type { MemberRow, StandOrderRow, StandRow, TeamInviteRow } from '../schema';
import { DAY, iso } from '../time';
import { needFlag, personView } from '../rules/people';
import { limitsOf } from '../rules/venues';
import { enqueue } from './reviews';
import { standCode } from './venues';
import {
  activeMembers, auditVenue, closeMatters, dropStands, givePlan, lastTapOf, openInvites, orderView, planState, priceOf, refuseAlcohol, teamSize, venueOf,
} from './biz.shared';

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

function checkAddress(check: Check, address: Address | undefined): Address {
  const postCode = check.text('address.postCode', address?.postCode, 10, { required: true });
  if (postCode && !/^\d{2}-\d{3}$/.test(postCode)) check.add('address.postCode', 'format');
  return {
    name: check.text('address.name', address?.name, TEXT.venueName, { required: true }),
    street: check.text('address.street', address?.street, TEXT.address, { required: true }),
    postCode,
    city: check.text('address.city', address?.city, TEXT.personName, { required: true }),
    phone: check.phone('address.phone', address?.phone, true) ?? '',
  };
}

/** The last digit of a NIP proves the other nine. */
const goodNip = (nip: string): boolean =>
  /^\d{10}$/.test(nip) && [6, 5, 7, 2, 3, 4, 5, 6, 7].reduce((sum, weight, i) => sum + weight * Number(nip[i]), 0) % 11 === Number(nip[9]);

function checkInvoice(check: Check, invoice: InvoiceData | undefined): InvoiceData {
  const nip = check.text('invoice.nip', invoice?.nip, 20, { required: true }).replace(/^PL/i, '').replace(/[\s-]/g, '');
  if (nip && !goodNip(nip)) check.add('invoice.nip', 'format');
  const email = check.text('invoice.email', invoice?.email, 200, { required: true });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) check.add('invoice.email', 'format');
  return {
    company: check.text('invoice.company', invoice?.company, TEXT.address, { required: true }), nip,
    address: check.text('invoice.address', invoice?.address, TEXT.address, { required: true }), email,
  };
}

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
  'biz.stands.order'(ctx, { venueId, quantity, design, delivery, address }) {
    const venue = venueOf(ctx, { venueId });
    const check = new Check();
    check.oneOf('quantity', quantity, [1, 3]);
    check.oneOf('delivery', delivery, ['courier', 'handover']);
    check.oneOf('design.color', design?.color, ['black', 'white']);
    const look: StandDesign = { color: design?.color, caption: check.text('design.caption', design?.caption, TEXT.standCaption) };
    const where = checkAddress(check, address);
    check.done();
    refuseAlcohol({ 'design.caption': look.caption });
    const open = ctx.db.by('standOrders', 'venueId', venue.id).filter(({ status }) => status === 'requested' || status === 'accepted');
    if (open.length >= LIMITS.openStandOrders) return overLimit('requests', LIMITS.openStandOrders);
    const row = ctx.db.put('standOrders', {
      id: newId(ctx), venueId: venue.id, status: 'requested', quantity, design: look, delivery, address: where,
      itemsGrosze: quantity === 3 ? PRICES.stand.three : PRICES.stand.one, shippingGrosze: PRICES.stand[delivery], paid: false, tracking: null, reason: null,
      createdAt: ctx.at, updatedAt: ctx.at,
    });
    enqueue(ctx, 'stand_order', row.id);
    return orderView(row);
  },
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
    return planState(ctx, venue);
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

  'biz.notify.get': (ctx, { venueId }) => mine(ctx, venueId).notify,
  'biz.notify.set'(ctx, { venueId, bookings, reviews, weeklyReport }) {
    const row = mine(ctx, venueId);
    const next = { bookings: bookings ?? row.notify.bookings, reviews: reviews ?? row.notify.reviews, weeklyReport: weeklyReport ?? row.notify.weeklyReport };
    const check = new Check();
    for (const [key, value] of Object.entries(next)) check.oneOf(key, value, [true, false]);
    check.done();
    return ctx.db.patch('members', row.id, { notify: next }).notify;
  },
});

const mine = (ctx: Ctx, venueId: string): MemberRow => activeMembers(ctx, venueId).find((row) => row.personId === ctx.me?.id) ?? notAllowed('role');
