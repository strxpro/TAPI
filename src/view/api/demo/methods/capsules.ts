/** The time capsule. What is inside leaves the engine only through `rules/capsules.ts`, and only once it is opened. */
import type { Capsule, Id } from '../../contract';
import { CAPSULE, TALK, TALK_THEMES, TEXT } from '../../../config/business';
import { Check, count, ensureBelow, fail, forUsers, invalid, newId, notAllowed, notFound, overLimit, type Handlers, type UserCtx } from '../context';
import type { CapsuleRow, CapsuleThingRow } from '../schema';
import { DAY, addDays, dateOf, instant, isDate, iso } from '../time';
import { capsuleOf, capsuleView, capsulesOf, inCapsule, leaveCapsule, peopleOf, sealCapsule, stateFor, tellCapsule, thingsOf } from '../rules/capsules';
import { attachPhoto, attachVoice } from '../rules/files';
import { areFriends, eitherBlocks } from '../rules/friends';
import { sampleThings } from '../rules/life';
import { needFlag } from '../rules/people';
import { membersOf } from '../rules/rooms';
import { openPlace } from '../rules/talks';
import { isPublic } from '../rules/venues';

const mine = (ctx: UserCtx, id: unknown): CapsuleRow => capsuleOf(ctx, id, ctx.me.id) ?? notFound();
const again = (ctx: UserCtx, id: Id): Capsule => capsuleView(ctx, mine(ctx, id), ctx.me.id);
/** Two who are no longer friends keep what is inside and add nothing. */
const isShut = (ctx: UserCtx, row: CapsuleRow): boolean => row.kind === 'pair' && peopleOf(ctx, row.id).some(({ personId }) => personId !== ctx.me.id && !areFriends(ctx, ctx.me.id, personId));
function filling(ctx: UserCtx, id: unknown): CapsuleRow {
  needFlag(ctx, 'friends');
  const row = mine(ctx, id);
  return row.sealedAt === null && !isShut(ctx, row) ? row : notAllowed('state');
}
const MOST = { photo: CAPSULE.photos, voice: CAPSULE.voices, text: CAPSULE.texts } as const;

export const capsules: Handlers = forUsers({
  'capsules.list': (ctx) => capsulesOf(ctx, ctx.me.id),
  'capsules.get': (ctx, { capsuleId }) => again(ctx, capsuleId),

  'capsules.create'(ctx, { name, theme, personId, talkId, venueId, opensOn, onReturn }) {
    needFlag(ctx, 'friends');
    const check = new Check();
    const title = check.text('name', name, TEXT.capsuleName, { required: true });
    if (theme !== undefined) check.oneOf('theme', theme, Object.keys(TALK_THEMES));
    if (personId !== undefined && talkId !== undefined) check.add('talkId', 'format');
    const last = addDays(dateOf(ctx.now), 365 * CAPSULE.years);
    if (onReturn === true) {
      if (opensOn !== undefined) check.add('opensOn', 'format');
      if (venueId === undefined) check.add('venueId', 'required');
    } else if (opensOn === undefined || opensOn === null) check.add('opensOn', 'required');
    else if (!isDate(opensOn)) check.add('opensOn', 'format');
    else if (opensOn <= dateOf(ctx.now)) check.add('opensOn', 'in_past');
    else if (opensOn > last) check.add('opensOn', 'too_far_ahead');
    check.done();
    const venue = venueId === undefined ? null : ctx.db.get('venues', venueId);
    if (venue === undefined || (venue && !isPublic(venue))) return notFound();
    if (personId !== undefined && (!areFriends(ctx, ctx.me.id, personId) || eitherBlocks(ctx, ctx.me.id, personId))) return notFound();
    const crew = talkId === undefined ? null : openPlace(ctx, talkId);
    if (crew && crew.kind !== 'crew') return notAllowed('state');
    if (ctx.db.by('capsulePeople', 'personId', ctx.me.id).filter((row) => ctx.db.get('capsules', row.capsuleId)?.openedAt === null).length >= CAPSULE.perPerson) return overLimit('capsules', CAPSULE.perPerson);
    // Starting and leaving in circles would ring at the others every time.
    ensureBelow(ctx, ctx.me.id, 'capsule', DAY, 'capsules', CAPSULE.perPerson);
    count(ctx, ctx.me.id, 'capsule');

    const day = opensOn ?? last;
    const opensAt = iso(instant(day, '00:00'));
    const row = ctx.db.put('capsules', {
      id: newId(ctx), kind: crew ? 'crew' : personId === undefined ? 'solo' : 'pair', name: title, theme: theme ?? crew?.head.theme ?? TALK.firstTheme.evening, venueId: venue?.id ?? null, talkId: crew?.id ?? null,
      onReturn: onReturn === true, opensOn: day, opensAt, closesAt: [iso(ctx.now + CAPSULE.fillDays * DAY), opensAt].sort()[0] ?? opensAt, createdAt: ctx.at, sealedAt: null, openedAt: null, told: [],
    });
    for (const id of [ctx.me.id, ...(crew ? membersOf(ctx, crew.id).map((one) => one.personId).filter((one) => one !== ctx.me.id) : personId === undefined ? [] : [personId])]) {
      ctx.db.put('capsulePeople', { id: `${row.id}:${id}`, capsuleId: row.id, personId: id, owner: id === ctx.me.id, joinedAt: ctx.at });
      if (id !== ctx.me.id) tellCapsule(ctx, row, id, 'capsule_started', ctx.me.id);
    }
    sampleThings(ctx, row);
    return again(ctx, row.id);
  },

  'capsules.put'(ctx, { capsuleId, thing }) {
    const row = filling(ctx, capsuleId);
    const check = new Check();
    check.oneOf('thing.type', thing?.type, Object.keys(MOST));
    check.done();
    if (thing.type !== 'text') needFlag(ctx, 'room_photos');
    const text = thing.type === 'voice' ? '' : check.text('thing.text', thing.text, thing.type === 'text' ? TEXT.capsuleText : TEXT.caption, { required: thing.type === 'text' });
    check.done();
    const most = MOST[thing.type];
    if (thingsOf(ctx, row.id).filter(({ personId, content }) => personId === ctx.me.id && content.type === thing.type).length >= most) return overLimit('capsule_things', most);
    const content: CapsuleThingRow['content'] = thing.type === 'photo' ? { type: 'photo', photo: attachPhoto(ctx, 'thing.photo', thing.photo, 'capsule'), text: text || null }
      : thing.type === 'voice' ? { type: 'voice', voice: attachVoice(ctx, 'thing.voice', thing.voice) } : { type: 'text', text };
    ctx.db.put('capsuleThings', { id: newId(ctx), capsuleId: row.id, personId: ctx.me.id, at: ctx.at, content });
    return again(ctx, row.id);
  },
  'capsules.takeBack'(ctx, { capsuleId }) {
    const row = mine(ctx, capsuleId);
    if (row.sealedAt !== null) return notAllowed('state');
    for (const thing of ctx.db.by('capsuleThings', 'capsuleId', row.id)) if (thing.personId === ctx.me.id) ctx.db.remove('capsuleThings', thing.id);
    return again(ctx, row.id);
  },
  'capsules.seal'(ctx, { capsuleId }) {
    const row = mine(ctx, capsuleId);
    if (!inCapsule(ctx, row.id, ctx.me.id)?.owner) return notAllowed('role');
    // Asked again after a lost answer: it is closed, which is what was wanted.
    if (row.sealedAt !== null) return again(ctx, row.id);
    if (!thingsOf(ctx, row.id).length) return notAllowed('state');
    sealCapsule(ctx, row, ctx.at);
    return again(ctx, row.id);
  },
  'capsules.open'(ctx, { capsuleId }) {
    const row = mine(ctx, capsuleId);
    const state = stateFor(ctx, row, ctx.me.id);
    if (state === 'opened') return again(ctx, row.id);
    if (state === 'filling') return notAllowed('state');
    if (state === 'sealed') return row.onReturn ? notAllowed('needs_tap') : fail('too_soon', { nextAt: row.opensAt });
    const opened = ctx.db.patch('capsules', row.id, { openedAt: ctx.at });
    for (const { personId } of peopleOf(ctx, row.id)) if (personId !== ctx.me.id) tellCapsule(ctx, opened, personId, 'capsule_opened', ctx.me.id);
    return again(ctx, row.id);
  },
  'capsules.removeThing'(ctx, { capsuleId, thingId }) {
    const row = mine(ctx, capsuleId);
    if (row.openedAt === null) return notAllowed('state');
    const thing = ctx.db.get('capsuleThings', thingId);
    if (thing && thing.capsuleId === row.id) {
      if (thing.personId !== ctx.me.id) return notFound();
      ctx.db.remove('capsuleThings', thing.id);
    }
    return again(ctx, row.id);
  },
  'capsules.leave'(ctx, { capsuleId }) {
    if (typeof capsuleId !== 'string') return invalid('capsuleId', 'format');
    leaveCapsule(ctx, capsuleId, ctx.me.id);
    return { ok: true };
  },
});
