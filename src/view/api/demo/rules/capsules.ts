/**
 * The time capsule. Whatever is put in never leaves the engine before the opening, not even to whoever put it in: every view
 * is made here, and `things` is `null` until `openedAt`. The rules: docs/KONTRAKT.md, „Kapsuła czasu”.
 */
import type { Capsule, CapsuleCard, CapsuleState, CapsuleThing, Id, Person } from '../../contract';
import { CAPSULE } from '../../../config/business';
import { firstName } from '../../talk';
import type { Ctx } from '../context';
import type { CapsulePersonRow, CapsuleRow, CapsuleThingRow } from '../schema';
import { dateOf, instant, iso, ms } from '../time';
import { blocks, eitherBlocks, pairOf } from './friends';
import { notify } from './notify';
import { DELETED_NAME, personView, visitsOf } from './people';
import { memberId } from './rooms';
import { refById } from './venues';

export const inCapsule = (ctx: Ctx, capsuleId: Id, personId: Id): CapsulePersonRow | undefined => ctx.db.get('capsulePeople', `${capsuleId}:${personId}`);
/** Longest in it first; of those who came together, the one who looks after it. */
export const peopleOf = (ctx: Ctx, capsuleId: Id): CapsulePersonRow[] =>
  [...ctx.db.by('capsulePeople', 'capsuleId', capsuleId)].sort((a, b) => (a.joinedAt === b.joinedAt ? Number(b.owner) - Number(a.owner) : a.joinedAt < b.joinedAt ? -1 : 1));
/** What is inside now. Sample friends think about it first, so a row may stand here before its time. */
export const thingsOf = (ctx: Ctx, capsuleId: Id): CapsuleThingRow[] =>
  ctx.db.by('capsuleThings', 'capsuleId', capsuleId).filter(({ at }) => at <= ctx.at).sort((a, b) => (a.at === b.at ? (a.id < b.id ? -1 : 1) : a.at < b.at ? -1 : 1));

/** The capsule as `personId` finds it. `null`: not in it, or the other one of the two is blocked, as with their conversation. */
export function capsuleOf(ctx: Ctx, capsuleId: unknown, personId: Id): CapsuleRow | null {
  const row = typeof capsuleId === 'string' ? ctx.db.get('capsules', capsuleId) : undefined;
  if (!row || !inCapsule(ctx, row.id, personId)) return null;
  return row.kind === 'pair' && peopleOf(ctx, row.id).some((one) => eitherBlocks(ctx, one.personId, personId)) ? null : row;
}

/** Tapped there on a day after the closing. A place that has gone for good keeps nobody waiting. */
function hasReturned(ctx: Ctx, row: CapsuleRow, personId: Id): boolean {
  const venue = row.venueId === null ? undefined : ctx.db.get('venues', row.venueId);
  if (!venue || venue.removedAt !== null) return true;
  const sealedOn = dateOf(ms(row.sealedAt ?? ctx.at), venue.timezone);
  return visitsOf(ctx, personId).some((tap) => tap.venueId === venue.id && dateOf(ms(tap.at), venue.timezone) > sealedOn);
}
export function stateFor(ctx: Ctx, row: CapsuleRow, personId: Id): CapsuleState {
  if (row.openedAt !== null) return 'opened';
  if (row.sealedAt === null) return 'filling';
  return row.opensAt <= ctx.at || (row.onReturn && hasReturned(ctx, row, personId)) ? 'ready' : 'sealed';
}

const personBy = (ctx: Ctx, id: Id): Person => {
  const person = ctx.db.get('people', id);
  return person ? personView(person) : { id, name: DELETED_NAME, avatar: null };
};

export function capsuleCard(ctx: Ctx, row: CapsuleRow, viewer: Id): CapsuleCard {
  const people = peopleOf(ctx, row.id);
  const added = new Set(thingsOf(ctx, row.id).map(({ personId }) => personId));
  const venue = row.venueId === null ? null : refById(ctx, row.venueId);
  const other = people.find(({ personId }) => personId !== viewer)?.personId;
  const talkId = row.kind === 'crew' ? row.talkId : row.kind === 'pair' && other ? (ctx.db.by('talks', 'pair', pairOf(viewer, other))[0]?.id ?? null) : null;
  return {
    id: row.id, kind: row.kind, name: row.name, theme: row.theme, venue, talkId: talkId !== null && ctx.db.get('roomMembers', memberId(talkId, viewer)) ? talkId : null,
    state: stateFor(ctx, row, viewer), opens: row.onReturn && venue ? { on: 'return', venue } : { on: 'date', date: row.opensOn }, opensAt: row.opensAt,
    closesAt: row.sealedAt === null ? row.closesAt : null, sealedAt: row.sealedAt, openedAt: row.openedAt,
    people: people.map(({ personId }) => ({ person: personBy(ctx, personId), me: personId === viewer, added: added.has(personId) })),
    mine: inCapsule(ctx, row.id, viewer)?.owner ?? false, createdAt: row.createdAt,
  };
}

function thingView(ctx: Ctx, { id, at, personId, content }: CapsuleThingRow, viewer: Id): CapsuleThing {
  return { id, at, by: personBy(ctx, personId), me: personId === viewer, ...content };
}
/** May this person look at it? The only door to what is inside: the answer of `capsules.*`, the files and the reports go through it. */
export const seesThing = (ctx: Ctx, viewer: Id, row: CapsuleThingRow): boolean =>
  (capsuleOf(ctx, row.capsuleId, viewer)?.openedAt ?? null) !== null && !blocks(ctx, viewer, row.personId);

export const capsuleView = (ctx: Ctx, row: CapsuleRow, viewer: Id): Capsule => ({
  ...capsuleCard(ctx, row, viewer),
  things: row.openedAt === null ? null : thingsOf(ctx, row.id).filter((thing) => seesThing(ctx, viewer, thing)).map((thing) => thingView(ctx, thing, viewer)),
});

const ORDER: Record<CapsuleState, number> = { ready: 0, filling: 1, sealed: 2, opened: 3 };
export function capsulesOf(ctx: Ctx, viewer: Id): CapsuleCard[] {
  return ctx.db.by('capsulePeople', 'personId', viewer)
    .flatMap(({ capsuleId }) => capsuleOf(ctx, capsuleId, viewer) ?? [])
    .map((row) => capsuleCard(ctx, row, viewer))
    .sort((a, b) => ORDER[a.state] - ORDER[b.state] || (a.state === 'opened' ? ((a.openedAt ?? '') < (b.openedAt ?? '') ? 1 : -1) : a.opensAt < b.opensAt ? -1 : 1) || (a.id < b.id ? -1 : 1));
}

/* ─── coming and going ─── */

/** Sample capsules stop moving with the calendar. */
export function keepCapsule(ctx: Ctx, row: CapsuleRow): void {
  ctx.db.put('capsules', row);
  for (const table of ['capsulePeople', 'capsuleThings'] as const) for (const one of ctx.db.by(table, 'capsuleId', row.id)) ctx.db.put(table, one);
}
export function dropCapsule(ctx: Ctx, capsuleId: Id): void {
  for (const table of ['capsulePeople', 'capsuleThings'] as const) for (const row of ctx.db.by(table, 'capsuleId', capsuleId)) ctx.db.remove(table, row.id);
  for (const row of ctx.db.all('notifications')) if (row.link.to === 'friends' && row.link.capsuleId === capsuleId) ctx.db.remove('notifications', row.id);
  ctx.db.remove('capsules', capsuleId);
}
/** Out, with everything of one's own. One that is closed and empty has nothing to wait for. */
export function leaveCapsule(ctx: Ctx, capsuleId: Id, personId: Id): void {
  const member = inCapsule(ctx, capsuleId, personId);
  const row = ctx.db.get('capsules', capsuleId);
  if (!member || !row) return;
  for (const thing of ctx.db.by('capsuleThings', 'capsuleId', capsuleId)) if (thing.personId === personId) ctx.db.remove('capsuleThings', thing.id);
  ctx.db.remove('capsulePeople', member.id);
  for (const entry of ctx.db.by('notifications', 'personId', personId)) if (entry.link.to === 'friends' && entry.link.capsuleId === capsuleId) ctx.db.remove('notifications', entry.id);
  const rest = peopleOf(ctx, capsuleId);
  const next = rest[0];
  if (!next || (row.sealedAt !== null && !thingsOf(ctx, capsuleId).length)) return dropCapsule(ctx, capsuleId);
  if (member.owner) ctx.db.patch('capsulePeople', next.id, { owner: true });
}
/** Whoever leaves a crew leaves its capsules too. */
export function leaveCapsulesOf(ctx: Ctx, talkId: Id, personId: Id): void {
  for (const row of ctx.db.by('capsules', 'talkId', talkId)) leaveCapsule(ctx, row.id, personId);
}

export function tellCapsule(ctx: Ctx, row: CapsuleRow, to: Id, kind: 'capsule_started' | 'capsule_ready' | 'capsule_opened', byId: Id | null = null, at?: string): void {
  const by = byId === null ? undefined : ctx.db.get('people', byId);
  if (by && eitherBlocks(ctx, by.id, to)) return;
  notify(ctx, { to, kind, link: { to: 'friends', capsuleId: row.id }, vars: { capsule: row.name, name: firstName(by?.name ?? '') }, ...(by ? { byId: by.id } : {}), ...(at ? { at } : {}) });
}

/** Closes by itself; one with nothing in it is gone. */
export function sealCapsule(ctx: Ctx, row: CapsuleRow, at: string): void {
  if (!thingsOf(ctx, row.id).length) return dropCapsule(ctx, row.id);
  // What a sample friend has not managed to put in stays out.
  for (const thing of ctx.db.by('capsuleThings', 'capsuleId', row.id)) if (thing.at > at) ctx.db.remove('capsuleThings', thing.id);
  ctx.db.patch('capsules', row.id, { sealedAt: at });
}

/** Its people hear of it once: on its day at `CAPSULE.ringAt`, or as soon as they are back in its place. */
export function tendCapsules(ctx: Ctx): void {
  for (const row of ctx.db.all('capsules')) {
    // The history of the sample waits until the first person signs in on this phone.
    if (row.openedAt !== null || peopleOf(ctx, row.id).some(({ personId }) => !ctx.db.get('people', personId))) continue;
    if (row.sealedAt === null) {
      if (row.closesAt <= ctx.at) sealCapsule(ctx, row, row.closesAt);
      continue;
    }
    const ringsAt = iso(instant(row.opensOn, CAPSULE.ringAt));
    const told = [...row.told];
    for (const { personId } of peopleOf(ctx, row.id)) {
      if (told.includes(personId) || !(ringsAt <= ctx.at || (row.onReturn && hasReturned(ctx, row, personId)))) continue;
      told.push(personId);
      if (capsuleOf(ctx, row.id, personId)) tellCapsule(ctx, row, personId, 'capsule_ready', null, ringsAt <= ctx.at ? ringsAt : undefined);
    }
    if (told.length > row.told.length) ctx.db.patch('capsules', row.id, { told });
  }
}
