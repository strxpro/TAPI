/** Open groups: a crew of `talks.*` that a town can see and ask to join. The rules: docs/KONTRAKT.md, „Grupy”. */
import type { GroupAsk, Id, OpenGroup, Person } from '../../contract';
import { GROUP, TALK } from '../../../config/business';
import { firstName } from '../../talk';
import { localeOf, newId, strangerName, type Ctx } from '../context';
import type { GroupAskRow, GroupRow, PersonRow, TalkRow } from '../schema';
import { DAY, iso } from '../time';
import { townHere } from '../towns';
import { areFriends, eitherBlocks } from './friends';
import { notify } from './notify';
import { isAsleep, personView } from './people';
import { crewsOf, enter, memberId, membersOf, say } from './rooms';

export const leadOf = (ctx: Ctx, groupId: Id): PersonRow | undefined => ctx.db.get('people', membersOf(ctx, groupId).find(({ owner }) => owner)?.personId ?? '');
const isFresh = (ctx: Ctx, row: GroupAskRow): boolean => row.at > iso(ctx.now - GROUP.askDays * DAY);
export const askTo = (ctx: Ctx, groupId: Id, personId: Id): GroupAskRow | undefined => ctx.db.by('groupAsks', 'personId', personId).find((row) => row.groupId === groupId && isFresh(ctx, row));
/** Whoever asked sees these two as the same thing: it waits. */
export const isWaiting = ({ state }: GroupAskRow): boolean => state === 'waiting' || state === 'refused';

/** Standing in the town for this person: taken down, led by nobody or by somebody with a block between, it is not there. */
export function groupFor(ctx: Ctx, groupId: unknown, personId: Id): { row: GroupRow; head: TalkRow } | null {
  const row = typeof groupId === 'string' ? ctx.db.get('groups', groupId) : undefined;
  const head = row && ctx.db.get('talks', row.id);
  if (!row || !head || row.takenDown) return null;
  if (ctx.db.get('roomMembers', memberId(row.id, personId))) return { row, head };
  const lead = leadOf(ctx, row.id);
  if (!lead || lead.blocked || isAsleep(lead) || eitherBlocks(ctx, lead.id, personId)) return null;
  // Whom the lead has shown the door does not find it again.
  return ctx.db.get('talkLeavers', memberId(row.id, personId))?.by === 'owner' ? null : { row, head };
}

/** What waits for the decision of `leadId` in this group. */
export const waitingIn = (ctx: Ctx, groupId: Id, leadId: Id): { row: GroupAskRow; person: PersonRow }[] =>
  ctx.db.by('groupAsks', 'groupId', groupId).filter((row) => row.state === 'waiting' && row.at <= ctx.at && isFresh(ctx, row)).sort((a, b) => (a.at < b.at ? -1 : 1)).flatMap((row) => {
    const person = ctx.db.get('people', row.personId);
    return person && !person.blocked && !isAsleep(person) && !eitherBlocks(ctx, leadId, person.id) ? [{ row, person }] : [];
  });
export const ledBy = (ctx: Ctx, personId: Id): GroupRow[] =>
  ctx.db.by('roomMembers', 'personId', personId).flatMap(({ roomId, owner }) => (owner ? (ctx.db.get('groups', roomId) ?? []) : [])).filter(({ takenDown }) => !takenDown);

export function groupView(ctx: Ctx, row: GroupRow, head: TalkRow, viewer: Id): OpenGroup {
  const mine = ctx.db.get('roomMembers', memberId(row.id, viewer));
  const asked = mine ? undefined : askTo(ctx, row.id, viewer);
  const members = membersOf(ctx, row.id).length;
  return {
    // A picture of a crew is a private file of its people: the town sees the drawn sign.
    id: row.id, name: head.name, sign: head.sign, theme: head.theme ?? TALK.firstTheme.crew, topic: row.topic, about: row.about, town: townHere(row), members, full: members >= TALK.crewMembers,
    my: mine ? (mine.owner ? 'lead' : 'in') : asked && isWaiting(asked) ? 'asked' : 'none', asks: mine?.owner ? waitingIn(ctx, row.id, viewer).length : null,
  };
}

export const askerView = (ctx: Ctx, viewer: Id, person: PersonRow): Person =>
  areFriends(ctx, viewer, person.id) ? personView(person) : { id: person.id, name: strangerName(person, localeOf(ctx)), avatar: person.avatar };
export const askView = (ctx: Ctx, viewer: Id, row: GroupAskRow, person: PersonRow): GroupAsk =>
  ({ id: row.id, group: { id: row.groupId, name: ctx.db.get('talks', row.groupId)?.name ?? '' }, person: askerView(ctx, viewer, person), handle: person.handle ?? null, text: row.text, at: row.at });

export function tellAsk(ctx: Ctx, row: GroupAskRow): void {
  const lead = leadOf(ctx, row.groupId);
  const person = ctx.db.get('people', row.personId);
  if (!lead || !person) return;
  notify(ctx, { to: lead.id, kind: 'group_ask', link: { to: 'friends', groupId: row.groupId }, byId: person.id, vars: { name: firstName(person.name), room: ctx.db.get('talks', row.groupId)?.name ?? '', text: row.text ?? '' }, at: row.at });
}

/** The door opens: from now on this person is one of the crew. */
export function letIn(ctx: Ctx, row: GroupAskRow): void {
  const head = ctx.db.get('talks', row.groupId);
  if (!head) return;
  enter(ctx, head.id, row.personId, { fromNo: head.lastNo, readNo: head.lastNo });
  say(ctx, head.id, row.personId, { type: 'info', info: 'joined', venueId: null });
  ctx.db.remove('groupAsks', row.id);
  notify(ctx, { to: row.personId, kind: 'group_accepted', link: { to: 'talk', talkId: head.id }, vars: { room: head.name } });
}

export function closeGroup(ctx: Ctx, groupId: Id): void {
  for (const row of ctx.db.by('groupAsks', 'groupId', groupId)) ctx.db.remove('groupAsks', row.id);
  for (const row of ctx.db.all('notifications')) if (row.link.to === 'friends' && row.link.groupId === groupId) ctx.db.remove('notifications', row.id);
  // One that TAPI took down stays so, also when the crew closes it by itself.
  if (!ctx.db.get('groups', groupId)?.takenDown) ctx.db.remove('groups', groupId);
}

/* ─── the sample people ─── */

/** The lead of a sample group says yes after a moment, and somebody from the sample wants to join a group of mine. */
export function tendGroups(ctx: Ctx): void {
  for (const row of ctx.db.all('groupAsks')) {
    if (!ctx.db.get('talks', row.groupId) || !ctx.db.get('people', row.personId) || !isFresh(ctx, row)) {
      ctx.db.remove('groupAsks', row.id);
      continue;
    }
    if (row.at > ctx.at) continue;
    if (!row.told) {
      ctx.db.patch('groupAsks', row.id, { told: true });
      if (row.state === 'waiting') tellAsk(ctx, row);
    }
    const free = membersOf(ctx, row.groupId).length < TALK.crewMembers && crewsOf(ctx, row.personId) < TALK.crewsPerPerson;
    if (row.answerAt && row.answerAt <= ctx.at && row.state === 'waiting' && free) letIn(ctx, row);
  }
}
/** Who from the sample would like to come. Nobody I know, block or have in it already. */
export function sampleAsk(ctx: Ctx, groupId: Id, leadId: Id, text: string): void {
  const person = ctx.db.all('people').find((one) => one.demo && one.id !== leadId && !areFriends(ctx, one.id, leadId) && !eitherBlocks(ctx, one.id, leadId)
    && !ctx.db.get('roomMembers', memberId(groupId, one.id)) && !ctx.db.by('groupAsks', 'groupId', groupId).some(({ personId }) => personId === one.id));
  if (person) ctx.db.put('groupAsks', { id: newId(ctx), groupId, personId: person.id, text, at: iso(ctx.now + 20_000), state: 'waiting', told: false });
}

/** Does this person ask to join something I lead? Then I may block or report them, also when we do not know each other. */
export const asksIn = (ctx: Ctx, leadId: Id, personId: Id): boolean => ledBy(ctx, leadId).some(({ id }) => ctx.db.by('groupAsks', 'groupId', id).some((row) => row.personId === personId && isWaiting(row) && row.at <= ctx.at));
/** A block between two people ends the requests of each to the groups of the other. */
export function dropGroupAsks(ctx: Ctx, a: Id, b: Id): void {
  for (const [lead, asker] of [[a, b], [b, a]] as const) {
    const led = new Set(ledBy(ctx, lead).map(({ id }) => id));
    for (const row of ctx.db.by('groupAsks', 'personId', asker)) if (led.has(row.groupId)) ctx.db.remove('groupAsks', row.id);
  }
}
