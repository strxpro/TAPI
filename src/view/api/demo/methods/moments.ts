/** Stories of friends beside those of venues. Who may see one is decided in `rules/moments.ts` alone. */
import type { Circle, Id, MomentViews, Person } from '../../contract';
import { MOMENT, REACTIONS, TALK_THEMES, TEXT } from '../../../config/business';
import { Check, forUsers, invalid, newId, newest, notFound, recent, uniq, type Ctx, type Handlers, type UserCtx } from '../context';
import type { MomentRow } from '../schema';
import { DAY, HOUR, iso } from '../time';
import { attachPhoto } from '../rules/files';
import { areFriends, eitherBlocks, friendsOf } from '../rules/friends';
import { sampleViews } from '../rules/life';
import { alwaysHides, countMoment, isLiveMoment, momentView, ringOf, ringsOf, seesMoment, viewsOf } from '../rules/moments';
import { reword } from '../rules/talks';
import { flagOn, needFlag, personView } from '../rules/people';
import { change, wipe } from '../rules/rooms';
import { isPublic, liveStories, maySee, storyRing } from '../rules/venues';
import { answerFriend } from './talks';

const peopleBy = (ctx: Ctx, ids: Iterable<Id>): Person[] => uniq(ids).flatMap((id) => ctx.db.get('people', id) ?? []).map(personView).sort((a, b) => a.name.localeCompare(b.name, 'pl'));

const mine = (ctx: UserCtx, id: unknown): MomentRow => {
  const row = typeof id === 'string' ? ctx.db.get('moments', id) : undefined;
  return row && row.personId === ctx.me.id && isLiveMoment(ctx, row) ? row : notFound();
};
/** Somebody else's that I can see now. */
const theirs = (ctx: UserCtx, id: unknown): MomentRow => {
  const row = typeof id === 'string' ? ctx.db.get('moments', id) : undefined;
  return row && row.personId !== ctx.me.id && seesMoment(ctx, ctx.me.id, row) ? row : notFound();
};

/** Only friends can be hidden from: one who is not any more sees nothing anyway. */
function fromWhom(ctx: UserCtx, field: string, ids: unknown): Id[] {
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) return invalid(field, 'format');
  return uniq(ids as Id[]).filter((id) => areFriends(ctx, ctx.me.id, id));
}

function markSeen(ctx: UserCtx, row: MomentRow, more: { reaction?: keyof typeof REACTIONS | null; messageId?: Id | null } = {}): void {
  const id = `${ctx.me.id}:${row.id}`;
  const old = ctx.db.get('momentSeen', id);
  ctx.db.put('momentSeen', { id, personId: ctx.me.id, momentId: row.id, at: old?.at ?? ctx.at, reaction: old?.reaction ?? null, messageId: old?.messageId ?? null, ...more });
}

function viewsView(ctx: UserCtx, row: MomentRow): MomentViews {
  return {
    people: viewsOf(ctx, row.id).filter(({ personId }) => !eitherBlocks(ctx, ctx.me.id, personId)).sort(newest(({ at }) => at)).flatMap(({ personId, at, reaction }) => {
      const person = ctx.db.get('people', personId);
      return person ? [{ person: personView(person), at, reaction }] : [];
    }),
    hiddenFrom: peopleBy(ctx, [...row.hiddenFrom, ...friendsOf(ctx, ctx.me.id).flatMap(({ id }) => (alwaysHides(ctx, ctx.me.id, id) ? [id] : []))]),
  };
}

const newestIn = (circle: Circle): string => (circle.of === 'friend' ? circle.ring.moments.at(-1)?.at : circle.ring.stories.at(-1)?.publishedAt) ?? '';

export const moments: Handlers = forUsers({
  'moments.circles'(ctx) {
    if (!flagOn(ctx, 'stories')) return { mine: null, left: 0, circles: [] };
    const venues = ctx.db.by('follows', 'personId', ctx.me.id).flatMap(({ venueId }) => ctx.db.get('venues', venueId) ?? []).filter((venue) => isPublic(venue) && liveStories(ctx, venue).length > 0);
    const circles: Circle[] = [...ringsOf(ctx, ctx.me.id).map((ring) => ({ of: 'friend' as const, ring })), ...venues.map((venue) => ({ of: 'venue' as const, ring: storyRing(ctx, venue) }))];
    return {
      mine: ringOf(ctx, ctx.me.id, ctx.me.id), left: Math.max(0, MOMENT.perDay - recent(ctx, ctx.me.id, 'moment', DAY).length),
      circles: circles.sort((a, b) => Number(a.ring.allSeen) - Number(b.ring.allSeen) || (newestIn(a) < newestIn(b) ? 1 : -1)),
    };
  },
  'moments.at'(ctx, { venueId }) {
    const venue = ctx.db.get('venues', venueId);
    if (!venue || !maySee(ctx, venue)) return notFound();
    const here = (row: MomentRow): boolean => row.venueId === venue.id;
    const own = ringOf(ctx, ctx.me.id, ctx.me.id, here);
    const friends = ringsOf(ctx, ctx.me.id, here).sort((a, b) => Number(a.allSeen) - Number(b.allSeen) || ((a.moments.at(-1)?.at ?? '') < (b.moments.at(-1)?.at ?? '') ? 1 : -1));
    return { venue: isPublic(venue) && liveStories(ctx, venue).length ? storyRing(ctx, venue) : null, friends: own ? [own, ...friends] : friends };
  },

  'moments.add'(ctx, { photo, theme, text, venueId, hideFrom }) {
    needFlag(ctx, 'stories');
    const check = new Check();
    const withPhoto = photo !== undefined && photo !== null;
    if (withPhoto && theme !== undefined && theme !== null) check.add('theme', 'format');
    if (!withPhoto) check.oneOf('theme', theme, Object.keys(TALK_THEMES));
    const words = check.text('text', text, TEXT.moment, { required: !withPhoto });
    check.done();
    const venue = venueId === undefined || venueId === null ? null : ctx.db.get('venues', venueId);
    if (venue === undefined || (venue && !isPublic(venue))) return notFound();
    const hiddenFrom = hideFrom === undefined ? [] : fromWhom(ctx, 'hideFrom', hideFrom);
    countMoment(ctx, ctx.me.id);
    const row = ctx.db.put('moments', {
      id: newId(ctx), personId: ctx.me.id, photo: withPhoto ? attachPhoto(ctx, 'photo', photo, 'moment') : null, theme: withPhoto ? null : (theme ?? null), text: words || null,
      venueId: venue?.id ?? null, at: ctx.at, until: iso(ctx.now + MOMENT.hours * HOUR), hiddenFrom, removedAt: null,
    });
    sampleViews(ctx, row);
    return momentView(ctx, ctx.me.id, row);
  },
  'moments.remove'(ctx, { momentId }) {
    const row = ctx.db.get('moments', momentId);
    if (row?.personId === ctx.me.id && row.removedAt === null) ctx.db.patch('moments', row.id, { removedAt: ctx.at });
    return { ok: true };
  },
  'moments.seen'(ctx, { momentIds }) {
    if (!Array.isArray(momentIds)) return invalid('momentIds', 'format');
    for (const id of momentIds.slice(0, 100)) {
      const row = ctx.db.get('moments', String(id));
      if (row && row.personId !== ctx.me.id && seesMoment(ctx, ctx.me.id, row) && !ctx.db.get('momentSeen', `${ctx.me.id}:${row.id}`)) markSeen(ctx, row);
    }
    return { ok: true };
  },
  'moments.seenBy': (ctx, { momentId }) => viewsView(ctx, mine(ctx, momentId)),
  'moments.hideFrom'(ctx, { momentId, personIds }) {
    const row = mine(ctx, momentId);
    return viewsView(ctx, ctx.db.patch('moments', row.id, { hiddenFrom: fromWhom(ctx, 'personIds', personIds) }));
  },
  'moments.hidden': (ctx) => peopleBy(ctx, friendsOf(ctx, ctx.me.id).flatMap(({ id }) => (alwaysHides(ctx, ctx.me.id, id) ? [id] : []))),
  'moments.setHidden'(ctx, { personId, hidden }) {
    if (typeof hidden !== 'boolean') return invalid('hidden', 'required');
    const id = `${ctx.me.id}:${personId}`;
    if (!hidden) ctx.db.remove('momentHidden', id);
    else if (!areFriends(ctx, ctx.me.id, personId)) return notFound();
    else ctx.db.put('momentHidden', { id, personId: ctx.me.id, hiddenId: personId });
    return { ok: true };
  },

  'moments.reply'(ctx, { momentId, text }) {
    const row = theirs(ctx, momentId);
    const check = new Check();
    const words = check.text('text', text, TEXT.message, { required: true });
    check.done();
    const message = answerFriend(ctx, row.personId, { type: 'moment', momentId: row.id, ownerId: row.personId, text: words, reaction: null });
    markSeen(ctx, row);
    return { talkId: message.roomId, messageId: message.id };
  },
  'moments.react'(ctx, { momentId, key }) {
    const row = theirs(ctx, momentId);
    if (key !== null && !(String(key) in REACTIONS)) return invalid('key', key === undefined ? 'required' : 'unknown');
    const seen = ctx.db.get('momentSeen', `${ctx.me.id}:${row.id}`);
    if ((seen?.reaction ?? null) === key) return momentView(ctx, ctx.me.id, row);
    const said = seen?.messageId ? ctx.db.get('roomMessages', seen.messageId) : undefined;
    const old = said?.content.type === 'moment' ? said : undefined;
    let messageId: Id | null = null;
    if (key === null) {
      if (old) wipe(ctx, old, 'author');
    } else if (old && old.content.type === 'moment') {
      const changed = change(ctx, old, { content: { ...old.content, reaction: key } });
      reword(ctx, changed);
      messageId = old.id;
    } else messageId = answerFriend(ctx, row.personId, { type: 'moment', momentId: row.id, ownerId: row.personId, text: null, reaction: key }).id;
    markSeen(ctx, row, { reaction: key, messageId });
    return momentView(ctx, ctx.me.id, row);
  },
});
