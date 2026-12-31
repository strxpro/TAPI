/** Who knows whom, and who does not want to see whom. */
import type { Id } from '../../contract';
import { FRIENDS } from '../../../config/business';
import { overLimit, type Ctx, type UserCtx } from '../context';
import type { FriendAskRow, PersonRow } from '../schema';
import { DAY, iso } from '../time';

const awake = (ctx: Ctx, id: Id): boolean => ctx.db.get('people', id)?.deletion?.why !== 'chosen';
/** Somebody whose account waits to be deleted is nobody's friend until they come back. */
export const areFriends = (ctx: Ctx, a: Id, b: Id): boolean => ctx.db.get('friends', `${a}:${b}`) !== undefined && awake(ctx, a) && awake(ctx, b);
export const friendsOf = (ctx: Ctx, personId: Id): PersonRow[] =>
  ctx.db.by('friends', 'personId', personId).flatMap(({ friendId }) => (areFriends(ctx, personId, friendId) ? (ctx.db.get('people', friendId) ?? []) : []));
export const blocks = (ctx: Ctx, by: Id, whom: Id): boolean => ctx.db.get('blocks', `${by}:${whom}`) !== undefined;
export const eitherBlocks = (ctx: Ctx, a: Id, b: Id): boolean => blocks(ctx, a, b) || blocks(ctx, b, a);

/** `TalkRow.pair` of these two, whichever comes first. */
export const pairOf = (a: Id, b: Id): string => [a, b].sort().join('|');

/** After a month a request is as if it never was, whatever the answer. */
export const askOpen = (ctx: Ctx, row: FriendAskRow): boolean => row.at > iso(ctx.now - FRIENDS.askDays * DAY);
export const askOf = (ctx: Ctx, from: Id, to: Id): FriendAskRow | undefined => ctx.db.by('friendAsks', 'personId', from).find((row) => row.toId === to && askOpen(ctx, row));

/** Whoever asked sees these two as the same thing: it waits. */
export const isAsked = ({ state }: FriendAskRow): boolean => state === 'waiting' || state === 'refused';

/** `invitedBy`: whose link it was. */
export function befriend(ctx: UserCtx, otherId: Id, invitedBy?: Id): void {
  const pair = [ctx.me.id, otherId] as const;
  if (pair.some((id) => ctx.db.by('friends', 'personId', id).length >= FRIENDS.max)) overLimit('friends', FRIENDS.max);
  for (const [personId, friendId] of [pair, [otherId, ctx.me.id] as const]) {
    ctx.db.put('friends', { id: `${personId}:${friendId}`, personId, friendId, since: ctx.at, ...(invitedBy ? { invitedBy } : {}) });
  }
  dropAsks(ctx, ctx.me.id, otherId);
}
export function dropAsks(ctx: Ctx, a: Id, b: Id): void {
  for (const id of [a, b]) for (const row of ctx.db.by('friendAsks', 'personId', id)) if (row.toId === a || row.toId === b) ctx.db.remove('friendAsks', row.id);
}

export function unfriend(ctx: Ctx, a: Id, b: Id): void {
  ctx.db.remove('friends', `${a}:${b}`);
  ctx.db.remove('friends', `${b}:${a}`);
}
