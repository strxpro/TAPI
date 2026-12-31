/** What a venue pays for: stands, stickers, the data for an invoice and the history of what it asked for. */
import type { Address, InvoiceData, InvoiceRow, StandDesign, StandOrder } from '../../contract';
import { LIMITS, ORDER_NAMES, STICKER_ORDER, TEXT } from '../../../config/business';
import { cleanNip } from '../../../config/nip';
import { orderBill } from '../../../config/orders';
import { Check, fail, forUsers, newId, newest, notAllowed, notFound, overLimit, page, type Ctx, type Handlers } from '../context';
import type { BillingRow, StandOrderRow, VenueRow } from '../schema';
import { workDayOf } from '../time';
import { isPublic, planOf } from '../rules/venues';
import { memberOf } from '../rules/people';
import { orderView, planState, refuseAlcohol, venueOf } from './biz.shared';
import { enqueue } from './reviews';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export function checkEmail(check: Check, field: string, value: unknown, required = false): string | null {
  const email = check.text(field, value, 254, { required }).toLowerCase();
  if (email && !EMAIL.test(email)) check.add(field, 'format');
  return email || null;
}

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

export function checkInvoice(check: Check, invoice: InvoiceData | undefined): InvoiceData {
  const typed = check.text('invoice.nip', invoice?.nip, 20, { required: true });
  const nip = cleanNip(typed);
  if (typed && nip === null) check.add('invoice.nip', 'format');
  const email = checkEmail(check, 'invoice.email', invoice?.email, true) ?? '';
  return {
    company: check.text('invoice.company', invoice?.company, TEXT.address, { required: true }), nip: nip ?? typed,
    address: check.text('invoice.address', invoice?.address, TEXT.address, { required: true }), email,
  };
}

/** Orders of the time before stickers have no kind. */
export const kindOf = ({ kind }: Pick<StandOrderRow, 'kind'>): 'stand' | 'stickers' => kind ?? 'stand';
export const orderName = (order: StandOrderRow, locale: 'pl' | 'en' | 'it'): string => ORDER_NAMES[kindOf(order)][locale];

interface Ask { quantity: number; design: StandDesign; delivery: StandOrder['delivery']; address: Address; expectGrosze?: number }
/** A request: we write back with an invoice. Nothing is made or sent before the transfer. */
export function placeOrder(ctx: Ctx, venue: VenueRow, kind: 'stand' | 'stickers', { quantity, design, delivery, address, expectGrosze }: Ask): StandOrder {
  const check = new Check();
  if (kind === 'stand') check.oneOf('quantity', quantity, [1, 3]);
  else if (check.int('quantity', quantity, STICKER_ORDER.min, STICKER_ORDER.max) % STICKER_ORDER.step !== 0) check.add('quantity', 'format');
  check.oneOf('delivery', delivery, ['courier', 'handover']);
  check.oneOf('design.color', design?.color, ['black', 'white']);
  const look: StandDesign = { color: design?.color, caption: check.text('design.caption', design?.caption, TEXT.standCaption) };
  const where = checkAddress(check, address);
  check.done();
  refuseAlcohol({ 'design.caption': look.caption });
  const open = ctx.db.by('standOrders', 'venueId', venue.id).filter((row) => kindOf(row) === kind && (row.status === 'requested' || row.status === 'accepted'));
  if (open.length >= LIMITS.openStandOrders) return overLimit('requests', LIMITS.openStandOrders);
  const { totalGrosze, ...bill } = orderBill({ kind, quantity, delivery, plan: planOf(ctx, venue), paid: planOf(ctx, venue) !== 'base' && venue.planBy === 'paid' });
  // The plan ended or the price changed while the form was open: nobody orders for a sum they have not seen.
  if (expectGrosze !== undefined && expectGrosze !== totalGrosze) return fail('conflict', { reason: 'changed', id: null });
  const row = ctx.db.put('standOrders', {
    id: newId(ctx), venueId: venue.id, kind, status: 'requested', quantity, design: look, delivery, address: where, ...bill,
    paid: false, tracking: null, reason: null, createdAt: ctx.at, updatedAt: ctx.at,
  });
  enqueue(ctx, 'stand_order', row.id);
  return orderView(row);
}

const ORDER_STATUS = { requested: 'open', accepted: 'accepted', shipped: 'accepted', delivered: 'accepted', cancelled: 'cancelled' } as const;
const planInvoice = ({ id, plan, period, priceGrosze, status, invoice, createdAt, reason }: BillingRow): InvoiceRow =>
  ({ id, what: { type: 'plan', plan, period }, totalGrosze: priceGrosze, status, paid: status === 'accepted', invoice, createdAt, reason });
const orderInvoice = (row: StandOrderRow): InvoiceRow => ({
  id: row.id, what: { type: kindOf(row), quantity: row.quantity }, totalGrosze: row.itemsGrosze + row.shippingGrosze, status: ORDER_STATUS[row.status], paid: row.paid,
  invoice: null, createdAt: row.createdAt, reason: row.reason,
});
const invoiceData = ({ invoice = null, nip = null }: VenueRow): { invoice: InvoiceData | null; nip: string | null } => ({ invoice, nip });

export const seen: Handlers = {
  /** Only a number for the venue and the day. Who opened it is written nowhere, so nobody can ever ask for it. */
  /** Nothing leaves the phone here, so Google is not asked and no rating is made up. */
  'venues.google': () => notAllowed('off'),
  'venues.viewed'(ctx, { venueId }) {
    const venue = ctx.db.get('venues', venueId);
    if (!venue || venue.removedAt !== null) return notFound();
    const own = ctx.me !== null && (ctx.me.isAdmin || memberOf(ctx, venue.id, ctx.me.id) !== undefined);
    if (own || !isPublic(venue)) return { ok: true };
    const date = workDayOf(ctx.now, venue.timezone);
    const id = `${venue.id}:${date}`;
    ctx.db.put('views', { id, venueId: venue.id, date, count: (ctx.db.get('views', id)?.count ?? 0) + 1 });
    return { ok: true };
  },
};

export const orders: Handlers = forUsers({
  'biz.stands.order': (ctx, { venueId, ...ask }) => placeOrder(ctx, venueOf(ctx, { venueId }), 'stand', ask),
  'biz.stickers.order': (ctx, { venueId, ...ask }) => placeOrder(ctx, venueOf(ctx, { venueId }), 'stickers', ask),
  'biz.results.setBill'(ctx, { venueId, averageBillGrosze }) {
    if (averageBillGrosze !== null) {
      const check = new Check();
      check.int('averageBillGrosze', averageBillGrosze, LIMITS.averageBillGrosze[0], LIMITS.averageBillGrosze[1]);
      check.done();
    }
    ctx.db.patch('venues', venueOf(ctx, { venueId }).id, { averageBillGrosze });
    return { averageBillGrosze };
  },
  'biz.plan.setRenewal'(ctx, { venueId, renew }) {
    const venue = venueOf(ctx, { venueId });
    const check = new Check();
    check.oneOf('renew', renew, [true, false]);
    check.done();
    if (planOf(ctx, venue) === 'base' || venue.planBy !== 'paid') return notAllowed('state');
    return planState(ctx, ctx.db.patch('venues', venue.id, { renew }));
  },
  'biz.invoices.list'(ctx, { venueId, ...args }) {
    const rows = [...ctx.db.by('billing', 'venueId', venueId).map(planInvoice), ...ctx.db.by('standOrders', 'venueId', venueId).map(orderInvoice)];
    return page(rows.sort(newest((row) => row.createdAt)), args, (row) => row.id, (row) => row);
  },
  'biz.invoices.data': (ctx, { venueId }) => invoiceData(venueOf(ctx, { venueId })),
  'biz.invoices.saveData'(ctx, { venueId, invoice }) {
    const check = new Check();
    const clean = invoice === null ? null : checkInvoice(check, invoice);
    check.done();
    return invoiceData(ctx.db.patch('venues', venueOf(ctx, { venueId }).id, { invoice: clean }));
  },
});
