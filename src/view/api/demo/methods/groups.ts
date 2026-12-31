/** Open groups: finding one, asking to join, deciding who comes in. */
import type { GroupTopic, Id, OpenGroup } from '../../contract';
import { GROUP, GROUP_TOPICS, TALK, TEXT } from '../../../config/business';
import { Check, fail, forUsers, invalid, newId, notAllowed, notFound, overLimit, page, plain, type Handlers, type UserCtx } from '../context';
import type { GroupRow, TalkRow } from '../schema';
import { DAY, MINUTE, iso, ms } from '../time';
import { townRef } from '../../towns/first';
import { askTo, askView, closeGroup, groupFor, groupView, isWaiting, leadOf, ledBy, letIn, sampleAsk, waitingIn } from '../rules/groups';
import { flagOn, needFlag } from '../rules/people';
import { crewsOf, memberId, membersOf } from '../rules/rooms';
import { myTalks, openPlace } from '../rules/talks';
import { checkTown, inTown } from '../towns';

const topics = Object.keys(GROUP_TOPICS) as GroupTopic[];

/** The crew, when I lead it. */
function mine(ctx: UserCtx, talkId: Id): TalkRow {
  const place = openPlace(ctx, talkId);
  if (place.kind !== 'crew') return notAllowed('state');
  return place.mine.owner ? place.head : notAllowed('role');
}
const view = (ctx: UserCtx, { row, head }: { row: GroupRow; head: TalkRow }): OpenGroup => groupView(ctx, row, head, ctx.me.id);

export const groups: Handlers = forUsers({
  'groups.list'(ctx, args) {
    const check = new Check();
    const town = checkTown(check, args.town);
    if (args.topic !== undefined) check.oneOf('topic', args.topic, topics);
    const words = plain(check.text('text', args.text, 60)).split(/\s+/).filter(Boolean);
    check.done();
    if (!flagOn(ctx, 'rooms')) return { items: [], cursor: null, mine: [] };
    const fits = (...texts: (string | null)[]): boolean => {
      const all = plain(texts.filter(Boolean).join(' '));
      return words.every((word) => all.includes(word));
    };
    const open = ctx.db.all('groups').flatMap((row) => {
      if ((args.topic !== undefined && row.topic !== args.topic) || !inTown(row, town)) return [];
      const found = groupFor(ctx, row.id, ctx.me.id);
      // My own stand above, in `mine`.
      if (!found || ctx.db.get('roomMembers', memberId(row.id, ctx.me.id))) return [];
      return fits(found.head.name, row.about, ...Object.values(GROUP_TOPICS[row.topic])) ? [view(ctx, found)] : [];
    }).sort((a, b) => b.members - a.members || (a.id < b.id ? -1 : 1));
    return {
      ...page(open, args, ({ id }) => id, (group) => group),
      mine: args.cursor ? [] : myTalks(ctx).filter(({ kind }) => kind === 'crew').flatMap((card) => {
        const found = groupFor(ctx, card.id, ctx.me.id);
        return fits(card.name, found?.row.about ?? null) ? [{ ...card, open: found && view(ctx, found) }] : [];
      }),
    };
  },
  'groups.publish'(ctx, { talkId, topic, about, town: townId }) {
    needFlag(ctx, 'rooms');
    const head = mine(ctx, talkId);
    const check = new Check();
    check.oneOf('topic', topic, topics);
    const words = check.optional('about', about, TEXT.groupAbout);
    const town = checkTown(check, townId);
    if (townId === undefined || townId === null) check.add('town', 'required');
    check.done();
    const old = ctx.db.get('groups', head.id);
    if (old?.takenDown) return notAllowed('blocked');
    const from = ms(ctx.me.createdAt) + GROUP.accountDays * DAY;
    if (from > ctx.now) return fail('too_soon', { nextAt: iso(from) });
    if (!old && ledBy(ctx, ctx.me.id).length >= GROUP.perPerson) return overLimit('groups', GROUP.perPerson);
    const row = ctx.db.put('groups', { id: head.id, topic, about: words, ...(town ? { town: townRef(town) } : {}), at: old?.at ?? ctx.at });
    if (!old) sampleAsk(ctx, head.id, ctx.me.id, 'Hej, można się dosiąść? Obiecuję nie wybierać deseru za wszystkich.');
    return view(ctx, { row, head });
  },
  'groups.unpublish'(ctx, { talkId }) {
    const head = mine(ctx, talkId);
    closeGroup(ctx, head.id);
    return { ok: true };
  },

  'groups.ask'(ctx, { groupId, text }) {
    needFlag(ctx, 'rooms');
    const check = new Check();
    const words = check.optional('text', text, TEXT.groupAsk);
    check.done();
    const found = groupFor(ctx, groupId, ctx.me.id) ?? notFound();
    if (ctx.db.get('roomMembers', memberId(found.row.id, ctx.me.id))) return fail('conflict', { reason: 'already_member', id: found.row.id });
    const before = askTo(ctx, found.row.id, ctx.me.id);
    if (before && isWaiting(before)) return view(ctx, found);
    if (membersOf(ctx, found.row.id).length >= TALK.crewMembers) return fail('full', { left: 0 });
    if (crewsOf(ctx, ctx.me.id) >= TALK.crewsPerPerson) return overLimit('talks', TALK.crewsPerPerson);
    const waiting = ctx.db.by('groupAsks', 'personId', ctx.me.id).filter((row) => isWaiting(row) && askTo(ctx, row.groupId, ctx.me.id) === row);
    if (waiting.length >= GROUP.asks) return overLimit('group_asks', GROUP.asks);
    // Taken back and asked again: it waits as before, and does not ring for the second time.
    if (before) ctx.db.patch('groupAsks', before.id, { state: before.state === 'refused_back' ? 'refused' : 'waiting', text: words });
    else {
      ctx.db.put('groupAsks', {
        id: newId(ctx), groupId: found.row.id, personId: ctx.me.id, text: words, at: ctx.at, state: 'waiting', told: false, ...(leadOf(ctx, found.row.id)?.demo ? { answerAt: iso(ctx.now + MINUTE / 2) } : {}),
      });
    }
    return view(ctx, found);
  },
  'groups.cancelAsk'(ctx, { groupId }) {
    const row = askTo(ctx, groupId, ctx.me.id);
    // A refused one only stops standing there, as every other: that it was refused is not told here either.
    if (row && isWaiting(row)) ctx.db.patch('groupAsks', row.id, { state: row.state === 'waiting' ? 'taken_back' : 'refused_back' });
    return { ok: true };
  },
  'groups.asks'(ctx, { groupId }) {
    const led = ledBy(ctx, ctx.me.id).filter(({ id }) => groupId === undefined || id === groupId);
    return led.flatMap(({ id }) => waitingIn(ctx, id, ctx.me.id)).sort((a, b) => (a.row.at < b.row.at ? -1 : 1)).map(({ row, person }) => askView(ctx, ctx.me.id, row, person));
  },
  'groups.answer'(ctx, { askId, accept }) {
    needFlag(ctx, 'rooms');
    if (typeof accept !== 'boolean') return invalid('accept', 'required');
    const found = ledBy(ctx, ctx.me.id).flatMap(({ id }) => waitingIn(ctx, id, ctx.me.id)).find(({ row }) => row.id === askId) ?? notFound();
    if (!accept) {
      ctx.db.patch('groupAsks', found.row.id, { state: 'refused' });
      return { ok: true };
    }
    if (membersOf(ctx, found.row.groupId).length >= TALK.crewMembers) return fail('full', { left: 0 });
    if (crewsOf(ctx, found.person.id) >= TALK.crewsPerPerson) {
      // They have found enough company in the meantime.
      ctx.db.remove('groupAsks', found.row.id);
      return { ok: true };
    }
    letIn(ctx, found.row);
    return { ok: true };
  },
});
