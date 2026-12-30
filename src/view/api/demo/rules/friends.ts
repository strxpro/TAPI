/** Who knows whom, and who does not want to see whom. */
import type { Id } from '../../contract';
import type { Ctx } from '../context';

export const areFriends = (ctx: Ctx, a: Id, b: Id): boolean => ctx.db.get('friends', `${a}:${b}`) !== undefined;
export const blocks = (ctx: Ctx, by: Id, whom: Id): boolean => ctx.db.get('blocks', `${by}:${whom}`) !== undefined;
export const eitherBlocks = (ctx: Ctx, a: Id, b: Id): boolean => blocks(ctx, a, b) || blocks(ctx, b, a);

export function unfriend(ctx: Ctx, a: Id, b: Id): void {
  ctx.db.remove('friends', `${a}:${b}`);
  ctx.db.remove('friends', `${b}:${a}`);
}
