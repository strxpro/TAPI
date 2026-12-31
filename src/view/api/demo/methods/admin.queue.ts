/** The stack of decisions. A decision works at once, its messages wait for the seconds in which it can be undone. */
import type { DecisionReason, Id, QueueContact, QueueItem, QueueKind, ReportCase, ReportTarget, SocialTarget, Statement, VenueApplication } from '../../contract';
import { LIMITS, QUEUE_KINDS } from '../../../config/business';
import { Check, count, ensureBelow, fail, forUsers, newId, newest, notAllowed, notFound, page, type Ctx, type Handlers } from '../context';
import type { BillingRow, DecisionRow, QueueRow, ReportRow, Row, TableName, TalkRow } from '../schema';
import type { Store } from '../store';
import { DAY, iso, ms } from '../time';
import { onlyOwnerOf } from '../rules/account';
import { notify, shortDate } from '../rules/notify';
import { leadOf } from '../rules/groups';
import { changeHead, wipe } from '../rules/rooms';
import { contentView, lineOf } from '../rules/talks';
import { bizVenue, venueRef } from '../rules/venues';
import {
  adminOrder, because, blockPerson, maskEmail, maskName, maskPhone, maskedPerson, moveOrder, orderTarget, ownersOf, personTarget, postOwners, restoreVenue, seal, statementOf, suspendVenue,
  tooLate, type Mail, type Post,
} from './admin.shared';
import { addMonths, audit, auditVenue, billingView, givePlan } from './biz.shared';
import { standingAt } from './venues';

const KINDS = Object.keys(QUEUE_KINDS) as QueueKind[];

/* ─── reading ─── */

interface Reported {
  text: string | null;
  photo: ReportCase['photo'];
  voice?: ReportCase['voice'];
  venueId: Id | null;
  /** Who answers for it. */
  personId: Id | null;
}

/** The content as it stands now, `null` = nobody will find it any more. */
function reported(ctx: Ctx, target: ReportTarget | SocialTarget, id: Id): Reported | null {
  const { db } = ctx;
  const nothing: Reported = { text: null, photo: null, venueId: null, personId: null };
  switch (target) {
    case 'venue': {
      const row = db.get('venues', id);
      return row ? { ...nothing, text: [row.name, row.about.pl].filter(Boolean).join('\n'), photo: row.photos[0] ?? null, venueId: row.id } : null;
    }
    case 'offer': {
      const row = db.get('offers', id);
      return row ? { ...nothing, text: [row.title.pl, row.terms.pl].filter(Boolean).join('\n'), photo: row.photo, venueId: row.venueId } : null;
    }
    case 'event': {
      const row = db.get('events', id);
      return row ? { ...nothing, text: [row.title.pl, row.about.pl].filter(Boolean).join('\n'), photo: row.cover, venueId: row.venueId } : null;
    }
    case 'story': {
      const row = db.get('stories', id);
      return row ? { ...nothing, text: row.text.pl || null, photo: row.photo, venueId: row.venueId } : null;
    }
    case 'review': {
      const row = db.get('reviews', id);
      return row ? { ...nothing, text: row.text, venueId: row.venueId, personId: row.personId } : null;
    }
    case 'room_message': {
      const row = db.get('roomMessages', id);
      if (!row) return null;
      return { ...nothing, text: lineOf(contentView(ctx, row.personId, row), 'pl') || null, photo: row.content.type === 'photo' ? row.content.photo : null, voice: row.content.type === 'voice' ? row.content.voice : null, personId: row.personId };
    }
    case 'room_photo': {
      const row = db.get('roomPhotos', id);
      return row ? { ...nothing, photo: row.photo, personId: row.personId } : null;
    }
    case 'person': {
      const row = db.get('people', id);
      return row ? { ...nothing, text: maskName(row.name), personId: row.id } : null;
    }
    case 'moment': {
      const row = db.get('moments', id);
      return row && row.removedAt === null ? { ...nothing, text: row.text, photo: row.photo, personId: row.personId, venueId: row.venueId } : null;
    }
    case 'capsule_thing': {
      const row = db.get('capsuleThings', id);
      // Only what somebody could see and reported: nobody can report what is still closed.
      if (!row || (db.get('capsules', row.capsuleId)?.openedAt ?? null) === null) return null;
      return { ...nothing, text: row.content.type === 'voice' ? null : row.content.text, photo: row.content.type === 'photo' ? row.content.photo : null, voice: row.content.type === 'voice' ? row.content.voice : null, personId: row.personId };
    }
    case 'venue_letter': {
      const row = db.get('letters', id);
      const thread = row && !row.removed ? db.get('letterThreads', row.threadId) : undefined;
      return row && thread ? { ...nothing, text: row.text, venueId: thread.venueId, personId: row.from === 'guest' ? thread.personId : null } : null;
    }
    case 'group': {
      const row = db.get('groups', id);
      const head = db.get('talks', id);
      return row && head && !row.takenDown ? { ...nothing, text: [head.name, row.about].filter(Boolean).join('\n'), personId: leadOf(ctx, id)?.id ?? null } : null;
    }
  }
}

/** What the admin's screens already have words for. `social` says what it really is. */
const CLOSEST: Record<SocialTarget, ReportTarget> = { moment: 'story', capsule_thing: 'room_message', group: 'room_message', venue_letter: 'room_message' };
const isSocial = (target: ReportTarget | SocialTarget): target is SocialTarget => target in CLOSEST;

/** Everybody who said the same about this thing since the matter was opened. */
const reportsOf = (ctx: Ctx, matter: QueueRow, first: ReportRow): ReportRow[] =>
  ctx.db.by('reports', 'targetId', first.targetId).filter((row) => row.target === first.target && row.at >= matter.at);

const emailsOf = (rows: readonly ReportRow[]): string[] => [...new Set(rows.flatMap(({ email }) => email ?? []))];

function reportCase(ctx: Ctx, matter: QueueRow, first: ReportRow): ReportCase {
  const what = reported(ctx, first.target, first.targetId);
  const all = reportsOf(ctx, matter, first);
  const venue = what?.venueId ? ctx.db.get('venues', what.venueId) : undefined;
  // The one of the newest report that names a coupon.
  const coupon = [...all].sort(newest((row) => row.at)).flatMap(({ claimId }) => (claimId ? (ctx.db.get('claims', claimId) ?? []) : []))[0];
  return {
    target: isSocial(first.target) ? CLOSEST[first.target] : first.target, social: isSocial(first.target) ? first.target : null,
    targetId: first.targetId, reason: first.reason, message: first.message, text: what?.text ?? null, photo: what?.photo ?? null, voice: what?.voice ?? null,
    venue: venue ? venueRef(venue) : null, count: Math.max(1, all.length), contacts: emailsOf(all).map(maskEmail),
    claim: coupon ? { title: coupon.title, status: coupon.status, at: coupon.createdAt } : null,
  };
}

const EMPTY_APPLICATION = { phone: '', message: '', document: null };
const quietly = (application: VenueApplication | null): VenueApplication => (application ? { ...application, phone: maskPhone(application.phone) } : EMPTY_APPLICATION);

/** Everybody the admin may have to call or write to in this matter. */
function contactOf(ctx: Ctx, row: QueueRow): QueueContact {
  const { db } = ctx;
  const none: QueueContact = { name: null, phone: null, emails: [] };
  switch (row.kind) {
    case 'venue':
      return { ...none, phone: db.get('venues', row.refId)?.application?.phone || null };
    case 'venue_claim':
      return { ...none, phone: db.get('members', row.refId)?.application?.phone || null };
    case 'report': {
      const first = db.get('reports', row.refId);
      return { ...none, emails: first ? emailsOf(reportsOf(ctx, row, first)) : [] };
    }
    case 'stand_order': {
      const address = db.get('standOrders', row.refId)?.address;
      return address ? { ...none, name: address.name, phone: address.phone } : none;
    }
    case 'billing': {
      const email = db.get('billing', row.refId)?.invoice.email;
      return { ...none, emails: email ? [email] : [] };
    }
    case 'venue_change':
    case 'account_deletion':
      return none;
  }
}

function itemView(ctx: Ctx, row: QueueRow): QueueItem | null {
  const { db } = ctx;
  const head = { id: row.id, at: row.at, dueAt: row.dueAt };
  switch (row.kind) {
    case 'venue':
    case 'venue_change': {
      const venue = db.get('venues', row.refId);
      if (!venue) return null;
      const view = bizVenue(ctx, venue, 'owner');
      return row.kind === 'venue' ? { ...head, kind: row.kind, venue: view, contact: quietly(venue.application) } : { ...head, kind: row.kind, venue: view };
    }
    case 'venue_claim': {
      const member = db.get('members', row.refId);
      const venue = member && db.get('venues', member.venueId);
      return member && venue ? { ...head, kind: row.kind, venue: bizVenue(ctx, venue, 'owner'), contact: quietly(member.application) } : null;
    }
    case 'report': {
      const first = db.get('reports', row.refId);
      return first ? { ...head, kind: row.kind, report: reportCase(ctx, row, first) } : null;
    }
    case 'stand_order': {
      const order = db.get('standOrders', row.refId);
      if (!order) return null;
      const view = adminOrder(ctx, order);
      return { ...head, kind: row.kind, order: { ...view, address: { ...view.address, name: maskName(view.address.name), phone: maskPhone(view.address.phone) } } };
    }
    case 'billing': {
      const request = db.get('billing', row.refId);
      const venue = request && db.get('venues', request.venueId);
      if (!request || !venue) return null;
      const view = billingView(request);
      return { ...head, kind: row.kind, venue: venueRef(venue), request: { ...view, invoice: { ...view.invoice, email: maskEmail(view.invoice.email) } } };
    }
    case 'account_deletion': {
      const person = db.get('people', row.refId);
      return person ? { ...head, kind: row.kind, person: maskedPerson(person), venues: onlyOwnerOf(ctx, person.id).map(venueRef) } : null;
    }
  }
}

/* ─── deciding ─── */

/** The store that also remembers how every changed row looked before. */
function recording(ctx: Ctx): { ctx: Ctx; before: DecisionRow['before'] } {
  const before: DecisionRow['before'] = [];
  const keep = (table: TableName, id: Id): void => {
    if (!before.some((row) => row.table === table && row.id === id)) before.push({ table, id, row: ctx.db.get(table, id) ?? null });
  };
  const db = Object.create(ctx.db) as Store;
  db.put = (table, row) => {
    keep(table, row.id);
    return ctx.db.put(table, row);
  };
  db.remove = (table, id) => {
    keep(table, id);
    ctx.db.remove(table, id);
  };
  return { ctx: { ...ctx, db }, before };
}

function removeContent(ctx: Ctx, post: Post, first: ReportRow, statement: Statement): void {
  const { db } = ctx;
  const { target, targetId: id } = first;
  const what = reported(ctx, target, id);
  if (!what) return;
  if (target === 'venue') {
    const venue = db.get('venues', id);
    if (venue && venue.status !== 'suspended' && venue.removedAt === null) suspendVenue(ctx, post, venue, statement);
    return;
  }
  if (target === 'person') {
    const person = db.get('people', id);
    if (person) blockPerson(ctx, person, statement);
    return;
  }
  if (target === 'offer') db.patch('offers', id, { removedAt: ctx.at });
  if (target === 'event') db.patch('events', id, { removedAt: ctx.at });
  if (target === 'story') db.patch('stories', id, { removedAt: ctx.at });
  if (target === 'review') db.remove('reviews', id);
  if (target === 'room_message') {
    const message = db.get('roomMessages', id);
    if (message) wipe(ctx, message, 'tapi');
  }
  if (target === 'room_photo') db.remove('roomPhotos', id);
  if (target === 'moment') db.patch('moments', id, { removedAt: ctx.at });
  if (target === 'capsule_thing') db.remove('capsuleThings', id);
  if (target === 'venue_letter') db.patch('letters', id, { removed: true });
  if (target === 'group') {
    // The crew stays with its people, the town does not see it any more.
    db.patch('groups', id, { takenDown: true });
    for (const row of db.by('groupAsks', 'groupId', id)) db.remove('groupAsks', row.id);
  }
  const authors = what.personId !== null ? [what.personId] : what.venueId !== null ? ownersOf(ctx, what.venueId).map(({ personId }) => personId) : [];
  for (const to of authors) post({ to, kind: 'content_removed', link: { to: 'inbox' }, vars: because(statement) });
}

/** The paid time begins now, or after the time that is already paid. */
function acceptBilling(ctx: Ctx, post: Post, request: BillingRow): void {
  const venue = ctx.db.get('venues', request.venueId) ?? notFound();
  const goesOn = venue.plan === request.plan && venue.planBy === 'paid' && venue.planUntil !== null && ms(venue.planUntil) > ctx.now;
  const from = goesOn && venue.planUntil !== null ? ms(venue.planUntil) : ctx.now;
  const until = addMonths(from, request.period === 'year' ? 12 : 1, venue.timezone);
  const monthGrosze = request.period === 'year' ? Math.round(request.priceGrosze / 12) : request.priceGrosze;
  givePlan(ctx, venue, { plan: request.plan, by: 'paid', until: iso(until), monthGrosze });
  ctx.db.patch('billing', request.id, { status: 'accepted' });
  postOwners(ctx, post, venue, {
    kind: 'biz_plan_active', link: { to: 'biz_plan', venueId: venue.id },
    vars: (locale) => ({ venue: venue.name, plan: request.plan.toUpperCase(), date: shortDate(until, locale, venue.timezone, ctx.now) }),
  });
}

function decide(ctx: Ctx, post: Post, matter: QueueRow, approve: boolean, said: Statement | null, undoUntil: string): void {
  const { db } = ctx;
  const statement: Statement = said ?? { reason: 'other', text: '', at: ctx.at };
  switch (matter.kind) {
    case 'venue': {
      const venue = db.get('venues', matter.refId) ?? notFound();
      if (approve && venue.status === 'suspended') return restoreVenue(ctx, post, venue);
      if (approve) {
        db.patch('venues', venue.id, { status: 'verified', inReview: false, statement: null, application: null, publicSince: venue.publicSince ?? ctx.at });
        return postOwners(ctx, post, venue, { kind: 'biz_venue_verified', link: { to: 'biz_today', venueId: venue.id }, vars: { venue: venue.name } });
      }
      if (venue.status === 'suspended') return suspendVenue(ctx, post, venue, statement);
      db.patch('venues', venue.id, { status: 'rejected', inReview: false, statement });
      return postOwners(ctx, post, venue, { kind: 'biz_venue_rejected', link: { to: 'biz_venue', venueId: venue.id }, vars: because(statement, venue) });
    }
    case 'venue_claim': {
      const member = db.get('members', matter.refId) ?? notFound();
      const venue = db.get('venues', member.venueId) ?? notFound();
      const refuse = (id: Id, personId: Id, why: Statement) => {
        db.patch('members', id, { access: 'refused', decidedAt: ctx.at, application: null });
        post({ to: personId, kind: 'biz_venue_rejected', link: { to: 'biz_venue', venueId: venue.id }, vars: because(why, venue), venueId: venue.id });
      };
      if (!approve) return refuse(member.id, member.personId, statement);
      if (member.application?.nip) db.patch('venues', venue.id, { nip: member.application.nip });
      // The card passes to its owner: from now on it says what they say, and the voices „Zaproś ten lokal” have done their work.
      if (venue.listing) {
        db.patch('venues', venue.id, { listing: null, publicSince: ctx.at, updatedAt: ctx.at });
        for (const wish of db.all('wishes')) if (wish.venueId === venue.id) db.remove('wishes', wish.id);
      }
      db.patch('members', member.id, { access: 'active', role: 'owner', decidedAt: ctx.at, application: null });
      post({ to: member.personId, kind: 'biz_venue_verified', link: { to: 'biz_today', venueId: venue.id }, vars: { venue: venue.name }, venueId: venue.id });
      // One owner was found, so the other requests for the same venue are answered too.
      for (const other of db.by('members', 'venueId', venue.id)) {
        if (other.id === member.id || other.access !== 'waiting') continue;
        refuse(other.id, other.personId, { reason: 'no_proof', text: '', at: ctx.at });
        for (const row of db.by('queue', 'refId', other.id)) if (row.open) db.patch('queue', row.id, { open: false, closedAt: ctx.at });
      }
      return;
    }
    case 'venue_change': {
      const venue = db.get('venues', matter.refId) ?? notFound();
      const { name, address, lat, lng } = venue.pendingChange ?? { name: null, address: null, lat: null, lng: null };
      const pin = { lat: lat ?? venue.lat, lng: lng ?? venue.lng };
      db.patch('venues', venue.id, {
        pendingChange: null, ...(approve ? { name: name ?? venue.name, address: address ?? venue.address, ...pin, ...(lat !== null || lng !== null ? standingAt(pin) : {}) } : {}),
      });
      return postOwners(ctx, post, venue, {
        kind: approve ? 'biz_change_accepted' : 'biz_change_rejected', link: { to: 'biz_venue', venueId: venue.id },
        vars: approve ? { venue: name ?? venue.name } : because(statement, venue),
      });
    }
    case 'report': {
      const first = db.get('reports', matter.refId) ?? notFound();
      const people = new Set(reportsOf(ctx, matter, first).flatMap(({ personId }) => personId ?? []));
      // Wrong data are corrected by hand, nothing disappears.
      if (approve && first.reason !== 'wrong_info' && first.reason !== 'wrong_photos') removeContent(ctx, post, first, statement);
      for (const to of people) post({ to, kind: approve ? 'report_accepted' : 'report_rejected', link: { to: 'inbox' }, vars: { text: statement.text } });
      return;
    }
    case 'stand_order': {
      const order = db.get('standOrders', matter.refId) ?? notFound();
      moveOrder(ctx, post, order, approve ? (order.status === 'requested' ? 'accepted' : 'shipped') : 'cancelled', { reason: statement.text });
      return;
    }
    case 'billing': {
      const request = db.get('billing', matter.refId) ?? notFound();
      if (approve) return acceptBilling(ctx, post, request);
      const venue = db.get('venues', request.venueId) ?? notFound();
      db.patch('billing', request.id, { status: 'rejected', reason: statement.text });
      return postOwners(ctx, post, venue, {
        kind: 'biz_plan_rejected', link: { to: 'biz_plan', venueId: venue.id }, vars: { venue: venue.name, plan: request.plan.toUpperCase(), text: statement.text },
      });
    }
    case 'account_deletion': {
      const person = db.get('people', matter.refId) ?? notFound();
      // The clock erases the account when the seconds to undo are over.
      db.patch('people', person.id, { deletion: { requestedAt: person.deletion?.requestedAt ?? matter.at, dueAt: undoUntil } });
      return;
    }
  }
}

function log(ctx: Ctx, matter: QueueRow, action: string, note: string | null): void {
  const { db } = ctx;
  if (matter.kind === 'account_deletion') {
    const person = db.get('people', matter.refId);
    if (person) return audit(ctx, action, personTarget(person), note);
  }
  if (matter.kind === 'stand_order') {
    const order = db.get('standOrders', matter.refId);
    if (order) return audit(ctx, action, orderTarget(ctx, order), note);
  }
  if (matter.kind === 'billing') {
    const request = db.get('billing', matter.refId);
    if (request) return audit(ctx, action, { type: 'billing', id: request.id, label: db.get('venues', request.venueId)?.name ?? '' }, note);
  }
  if (matter.kind === 'report') return audit(ctx, action, { type: 'report', id: matter.refId, label: matter.about?.split(':')[0] ?? '' }, note);
  const venue = db.get('venues', matter.kind === 'venue_claim' ? (db.get('members', matter.refId)?.venueId ?? '') : matter.refId);
  if (venue) auditVenue(ctx, action, venue, note);
}

const NEEDS_WORDS = (matter: QueueRow, approve: boolean): boolean => !approve || matter.kind === 'report';

/** Messages of decisions that nobody took back. */
export function settleDecisions(ctx: Ctx): void {
  for (const row of ctx.db.by('decisions', 'settled', false)) {
    if (row.undoUntil > ctx.at) continue;
    for (const mail of row.after as Mail[]) notify(ctx, { ...mail, at: row.undoUntil });
    ctx.db.patch('decisions', row.id, { settled: true, before: [], after: [] });
  }
}

export const queue: Handlers = forUsers({
  'admin.queue.list'(ctx, args) {
    if (args.kinds !== undefined && (!Array.isArray(args.kinds) || args.kinds.some((kind) => !KINDS.includes(kind)))) return fail('invalid', { fields: { kinds: 'unknown' } });
    const open = ctx.db.by('queue', 'open', true).flatMap((row) => {
      const item = itemView(ctx, row);
      return item ? [item] : [];
    });
    const late = '9999';
    const items = open.filter(({ kind }) => !args.kinds?.length || args.kinds.includes(kind))
      .sort((a, b) => ((a.dueAt ?? late) === (b.dueAt ?? late) ? (a.at < b.at ? -1 : 1) : (a.dueAt ?? late) < (b.dueAt ?? late) ? -1 : 1));
    return {
      ...page(items, args, ({ id }) => id, (item) => item),
      counts: Object.fromEntries(KINDS.map((kind) => [kind, open.filter((item) => item.kind === kind).length])) as Record<QueueKind, number>,
    };
  },
  'admin.queue.decide'(ctx, { itemId, approve, reason, text }) {
    const check = new Check();
    check.oneOf('approve', approve, [true, false]);
    check.done();
    const matter = ctx.db.get('queue', itemId) ?? notFound();
    if (!matter.open) return fail('conflict', { reason: 'changed', id: matter.id });
    if (matter.kind === 'account_deletion' && !approve) return notAllowed('state');
    const statement = NEEDS_WORDS(matter, approve) ? statementOf(ctx, reason, text) : null;
    const undoUntil = iso(ctx.now + LIMITS.undoSeconds * 1_000);
    const after: Mail[] = [];
    // The log comes first: an undone decision was still made, so it is not part of what is put back.
    log(ctx, matter, 'admin.queue.decide', statement?.text ?? null);
    const { ctx: recorded, before } = recording(ctx);
    decide(recorded, (mail) => void after.push(seal(ctx, mail)), matter, approve, statement, undoUntil);
    if (recorded.db.get('queue', matter.id)?.open) recorded.db.patch('queue', matter.id, { open: false, closedAt: ctx.at });
    const row = ctx.db.put('decisions', {
      id: newId(ctx), queueId: matter.id, approve, reason: (statement?.reason ?? null) as DecisionReason | null, text: statement?.text ?? '', at: ctx.at, undoUntil,
      settled: false, before, after,
    });
    return { decisionId: row.id, undoUntil };
  },
  'admin.queue.reveal'(ctx, { itemId }) {
    const matter = ctx.db.get('queue', itemId);
    if (!matter?.open) return notFound();
    ensureBelow(ctx, ctx.me.id, 'reveal', DAY, 'requests', LIMITS.revealsPerDay);
    count(ctx, ctx.me.id, 'reveal');
    log(ctx, matter, 'admin.queue.reveal', null);
    return contactOf(ctx, matter);
  },
  'admin.queue.undo'(ctx, { decisionId }) {
    const row = ctx.db.get('decisions', decisionId) ?? notFound();
    if (row.settled || row.undoUntil <= ctx.at) return tooLate();
    for (const { table, id, row: old } of [...row.before].reverse()) {
      if (table === 'talks') {
        // The head of a conversation counts on: people may have written in the meantime. Only the pin comes back.
        const pinId = (old as TalkRow | null)?.pinId;
        if (pinId) changeHead(ctx, id, { pinId });
        continue;
      }
      if (old === null) ctx.db.remove(table as TableName, id);
      else ctx.db.put(table as TableName, old as Row as never);
    }
    ctx.live.renew();
    ctx.db.remove('decisions', row.id);
    const matter = ctx.db.get('queue', row.queueId);
    if (matter) log(ctx, matter, 'admin.queue.undo', null);
    return { ok: true };
  },
});
