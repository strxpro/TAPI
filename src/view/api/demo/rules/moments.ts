/** Stories of friends: who sees one, for how long, and what is left of it in a conversation. The rules: docs/KONTRAKT.md, „Relacje znajomych”. */
import type { Id, Moment, MomentRing, TalkMoment } from '../../contract';
import { MOMENT } from '../../../config/business';
import { count, ensureBelow, type Ctx } from '../context';
import type { MomentRow } from '../schema';
import { DAY } from '../time';
import { areFriends, eitherBlocks, friendsOf } from './friends';
import { flagOn, personView } from './people';
import { refById } from './venues';

export const isLiveMoment = (ctx: Ctx, row: MomentRow): boolean => row.until > ctx.at && row.at <= ctx.at && row.removedAt === null;
/** For good, `by` never shows this person a story. */
export const alwaysHides = (ctx: Ctx, by: Id, from: Id): boolean => ctx.db.get('momentHidden', `${by}:${from}`) !== undefined;

/** Everything that decides whether `viewer` may see it, in one place: lists, the photo itself, quotes and reports ask here. */
export function seesMoment(ctx: Ctx, viewer: Id, row: MomentRow): boolean {
  if (!flagOn(ctx, 'stories') || !isLiveMoment(ctx, row)) return false;
  if (row.personId === viewer) return true;
  return areFriends(ctx, viewer, row.personId) && !eitherBlocks(ctx, viewer, row.personId) && !ctx.db.get('people', row.personId)?.blocked
    && !row.hiddenFrom.includes(viewer) && !alwaysHides(ctx, row.personId, viewer);
}

/** Sample friends look at it at their own pace, so a row may stand here before its time. */
const seenBy = (ctx: Ctx, momentId: Id, personId: Id) => {
  const row = ctx.db.get('momentSeen', `${personId}:${momentId}`);
  return row && row.at <= ctx.at ? row : undefined;
};
export const viewsOf = (ctx: Ctx, momentId: Id) =>
  ctx.db.by('momentSeen', 'momentId', momentId).filter((row) => row.at <= ctx.at && ctx.db.get('people', row.personId) !== undefined);

export function momentView(ctx: Ctx, viewer: Id, row: MomentRow): Moment {
  const mine = row.personId === viewer;
  const seen = mine ? undefined : seenBy(ctx, row.id, viewer);
  return {
    id: row.id, photo: row.photo, theme: row.theme, text: row.text, venue: row.venueId === null ? null : refById(ctx, row.venueId), at: row.at, until: row.until,
    seen: mine || seen !== undefined, reaction: seen?.reaction ?? null, views: mine ? viewsOf(ctx, row.id).length : null,
  };
}

/** `null` = nothing `viewer` could see. */
export function ringOf(ctx: Ctx, viewer: Id, personId: Id, fits: (row: MomentRow) => boolean = () => true): MomentRing | null {
  const person = ctx.db.get('people', personId);
  const rows = ctx.db.by('moments', 'personId', personId).filter((row) => fits(row) && seesMoment(ctx, viewer, row)).sort((a, b) => (a.at < b.at ? -1 : 1));
  if (!person || !rows.length) return null;
  const moments = rows.map((row) => momentView(ctx, viewer, row));
  return { person: personView(person), me: personId === viewer, moments, allSeen: moments.every(({ seen }) => seen) };
}
export const ringsOf = (ctx: Ctx, viewer: Id, fits?: (row: MomentRow) => boolean): MomentRing[] => friendsOf(ctx, viewer).flatMap(({ id }) => ringOf(ctx, viewer, id, fits) ?? []);

/** In the conversation of two. What the reader cannot see any more leaves nothing behind. */
export function talkMoment(ctx: Ctx, viewer: Id, momentId: Id, ownerId: Id): TalkMoment {
  const row = ctx.db.get('moments', momentId);
  const mine = ownerId === viewer;
  if (!row || !seesMoment(ctx, viewer, row)) return { id: momentId, mine, gone: true, photo: null, theme: null, text: null, venue: null };
  const { photo, theme, text, venueId } = row;
  return { id: momentId, mine, gone: false, photo, theme, text, venue: venueId === null ? null : refById(ctx, venueId) };
}

/** Is somebody's report about this still waiting? Then it stays, for the admin alone. */
export const isUnderReport = (ctx: Ctx, target: string, id: Id): boolean => ctx.db.by('queue', 'about', `${target}:${id}`).some(({ open }) => open);

/** After 24 hours, or when the author has taken it away, nothing is kept. */
export function tendMoments(ctx: Ctx): void {
  for (const row of ctx.db.all('moments')) {
    if ((row.until > ctx.at && row.removedAt === null) || isUnderReport(ctx, 'moment', row.id)) continue;
    for (const seen of ctx.db.by('momentSeen', 'momentId', row.id)) ctx.db.remove('momentSeen', seen.id);
    ctx.db.remove('moments', row.id);
  }
  // A sample story is replaced by the next one without passing through here.
  for (const seen of ctx.db.all('momentSeen')) if (!ctx.db.get('moments', seen.momentId)) ctx.db.remove('momentSeen', seen.id);
}

export function countMoment(ctx: Ctx, personId: Id): void {
  ensureBelow(ctx, personId, 'moment', DAY, 'moments', MOMENT.perDay);
  count(ctx, personId, 'moment');
}
