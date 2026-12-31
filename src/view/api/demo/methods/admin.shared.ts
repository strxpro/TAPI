/** What the admin's screens share: masks, decisions about things of others, and messages that can wait. */
import type { AdminStandOrder, AuditEntry, DecisionReason, Id, Masked, StandOrderStatus, Statement } from '../../contract';
import { DECISION_REASONS, TEXT } from '../../../config/business';
import { Check, fail, newId, notAllowed, notFound, type Ctx } from '../context';
import type { MemberRow, PersonRow, StandOrderRow, VenueRow } from '../schema';
import { cancelFutureBookings } from '../rules/account';
import { notify, type Message } from '../rules/notify';
import { venueRef } from '../rules/venues';
import { enqueue } from './reviews';
import { standCode } from './venues';
import { kindOf, orderName } from './biz.orders';
import { activeMembers, closeMatters, dropStands, orderView } from './biz.shared';

/* ─── masks ─── */

const DOTS = '•••••';
/** "Kasia Zając" → "K••••• Z." */
export function maskName(name: string): Masked {
  const [first = '', ...rest] = name.trim().split(/\s+/);
  const last = rest.at(-1);
  return first ? `${[...first][0]}${DOTS}${last ? ` ${[...last][0]}.` : ''}` : '';
}
/** "kasia@gmail.com" → "k•••@g•••.com" */
export function maskEmail(email: string): Masked {
  const [user = '', host = ''] = email.split('@');
  return `${user[0] ?? ''}•••@${host[0] ?? ''}•••${host.slice(host.lastIndexOf('.'))}`;
}
/** "+48 512 345 770" → "••• ••• 770" */
export const maskPhone = (phone: string): Masked => (phone ? `••• ••• ${phone.replace(/\D/g, '').slice(-3)}` : '');
export const maskedPerson = (person: PersonRow) => ({ id: person.id, name: maskName(person.name), email: maskEmail(person.email) });
export const ownersOf = (ctx: Ctx, venueId: Id): MemberRow[] => activeMembers(ctx, venueId).filter(({ role }) => role === 'owner');

/** People are named in the log by their mask: the log is read more often than anybody has a reason to know. */
export const personTarget = (person: PersonRow): AuditEntry['target'] => ({ type: 'person', id: person.id, label: maskName(person.name) || maskEmail(person.email) });

/* ─── reasons ─── */

/** Whoever loses something must be told why, in a chosen reason and in words. */
export function statementOf(ctx: Ctx, reason: DecisionReason | undefined, text: string | undefined): Statement {
  const check = new Check();
  check.oneOf('reason', reason, Object.keys(DECISION_REASONS));
  const words = check.text('text', text, TEXT.reason, { required: true });
  check.done();
  return { reason: reason ?? 'other', text: words, at: ctx.at };
}

/* ─── messages that go out now or after the seconds to undo ─── */

/** Already in the language of the recipient, so it can wait as plain data. */
export type Mail = Omit<Message, 'vars' | 'at'> & { vars: Record<string, string | number> };
export type Post = (mail: Omit<Message, 'at'>) => void;

export function seal(ctx: Ctx, { vars, ...message }: Omit<Message, 'at'>): Mail {
  const locale = ctx.db.get('people', message.to)?.locale ?? 'pl';
  return { ...message, vars: typeof vars === 'function' ? vars(locale) : (vars ?? {}) };
}
export const postNow = (ctx: Ctx): Post => (mail) => void notify(ctx, mail);

/** Like `notifyTeam`, to the owners alone. */
export function postOwners(ctx: Ctx, post: Post, venue: VenueRow, mail: Omit<Message, 'to' | 'venueId' | 'at'>): void {
  for (const { personId } of ownersOf(ctx, venue.id)) post({ ...mail, to: personId, venueId: venue.id });
}
export const because = (statement: Statement, venue?: VenueRow): Message['vars'] =>
  (locale) => ({ venue: venue?.name ?? '', reason: DECISION_REASONS[statement.reason][locale], text: statement.text });

/* ─── venues and people ─── */

export function suspendVenue(ctx: Ctx, post: Post, venue: VenueRow, statement: Statement): void {
  ctx.db.patch('venues', venue.id, { status: 'suspended', statement, inReview: false });
  postOwners(ctx, post, venue, { kind: 'biz_venue_suspended', link: { to: 'biz_venue', venueId: venue.id }, vars: because(statement, venue) });
}
export function restoreVenue(ctx: Ctx, post: Post, venue: VenueRow): void {
  ctx.db.patch('venues', venue.id, { status: 'verified', statement: null, inReview: false, application: null });
  postOwners(ctx, post, venue, { kind: 'biz_venue_restored', link: { to: 'biz_today', venueId: venue.id }, vars: { venue: venue.name } });
}
/** Every call checks it, so it works from this moment. */
export function blockPerson(ctx: Ctx, person: PersonRow, statement: Statement): void {
  if (person.isAdmin) notAllowed('role');
  ctx.db.patch('people', person.id, { blocked: statement });
  cancelFutureBookings(ctx, person.id);
}

/* ─── stands ─── */

export function adminOrder(ctx: Ctx, order: StandOrderRow): AdminStandOrder {
  const venue = ctx.db.get('venues', order.venueId) ?? notFound();
  const stands = ctx.db.by('stands', 'orderId', order.id);
  return {
    ...orderView(order), venue: venueRef(venue), codes: stands.filter(({ type }) => type === 'stand').map(({ code }) => code),
    stickerCode: stands.find(({ type }) => type === 'sticker')?.code ?? null,
  };
}

const STEPS: Record<StandOrderStatus, readonly StandOrderStatus[]> = {
  requested: ['accepted', 'cancelled'], accepted: ['shipped', 'cancelled'], shipped: ['delivered'], delivered: [], cancelled: [],
};

/** One step of an order with everything that comes with it: codes, switching on, messages, the queue. */
export function moveOrder(ctx: Ctx, post: Post, order: StandOrderRow, to: StandOrderStatus, change: { tracking?: string | null; reason?: string | null } = {}): StandOrderRow {
  if (!STEPS[order.status].includes(to)) return notAllowed('state');
  const { db } = ctx;
  const venue = db.get('venues', order.venueId) ?? notFound();
  const tracking = change.tracking === undefined ? order.tracking : change.tracking;
  const next = db.patch('standOrders', order.id, { status: to, tracking, updatedAt: ctx.at, reason: to === 'cancelled' ? (change.reason ?? null) : order.reason });
  const link = { to: 'biz_stands', venueId: venue.id } as const;
  if (to === 'accepted') {
    const code = (type: 'stand' | 'sticker') =>
      db.put('stands', { id: newId(ctx), venueId: venue.id, type, code: standCode(ctx), active: false, lastTapAt: null, orderId: order.id });
    if (kindOf(order) === 'stand') for (let n = 0; n < order.quantity; n++) code('stand');
    // All stickers of one parcel carry one code: they are printed on one sheet.
    if (order.stickers) code('sticker');
    postOwners(ctx, post, venue, { kind: 'biz_stand_accepted', link, vars: (locale) => ({ what: orderName(order, locale) }) });
  } else if (to === 'shipped') {
    for (const stand of db.by('stands', 'orderId', order.id)) db.patch('stands', stand.id, { active: true });
    postOwners(ctx, post, venue, { kind: 'biz_stand_shipped', link, vars: (locale) => ({ venue: venue.name, what: orderName(order, locale), text: tracking ?? '' }) });
  } else if (to === 'cancelled') {
    dropStands(ctx, order.id);
    postOwners(ctx, post, venue, { kind: 'biz_stand_cancelled', link, vars: (locale) => ({ venue: venue.name, what: orderName(order, locale), text: change.reason ?? '' }) });
  }
  closeMatters(ctx, order.id, ['stand_order']);
  // Paid before it was accepted: it comes back to the queue at once, ready to be sent.
  if (to === 'accepted' && next.paid) enqueue(ctx, 'stand_order', order.id);
  return next;
}
export const orderTarget = (ctx: Ctx, order: StandOrderRow): AuditEntry['target'] => ({ type: 'stand_order', id: order.id, label: ctx.db.get('venues', order.venueId)?.name ?? '' });

export const personRow = (ctx: Ctx, id: Id): PersonRow => ctx.db.get('people', id) ?? notFound();
export const venueRow = (ctx: Ctx, id: Id): VenueRow => {
  const venue = ctx.db.get('venues', id);
  return venue && venue.removedAt === null ? venue : notFound();
};
/** Why something was done by hand: the log keeps it. */
export function noteOf(field: string, text: string, required = true): string {
  const check = new Check();
  const words = check.text(field, text, TEXT.reason, { required });
  check.done();
  return words;
}
export const tooLate = (): never => fail('conflict', { reason: 'too_late', id: null });
