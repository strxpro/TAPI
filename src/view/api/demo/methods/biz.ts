/** Everything that happens inside a venue. How a person gets one is in `venues.ts`. */
import { methodInfo, type ArgsOf, type MethodName, type ResultOf } from '../../contract';
import type { Ctx, Handlers } from '../context';
import { memberOf } from '../rules/people';
import { card } from './biz.card';
import { day } from './biz.day';
import { events } from './biz.events';
import { bizLetters } from './letters';
import { orders, seen } from './biz.orders';
import { promo } from './biz.promo';
import { auditVenue } from './biz.shared';
import { team } from './biz.team';

/** The admin may act in every venue, and every change made there is written down. */
function watched<M extends MethodName>(method: M, work: (ctx: Ctx, args: ArgsOf<M>) => ResultOf<M>): (ctx: Ctx, args: ArgsOf<M>) => ResultOf<M> {
  if (methodInfo(method).kind !== 'write') return work;
  return (ctx, args) => {
    const { venueId } = args as { venueId: string };
    const stranger = ctx.me?.isAdmin === true && !memberOf(ctx, venueId, ctx.me.id);
    const result = work(ctx, args);
    const venue = stranger ? ctx.db.get('venues', venueId) : undefined;
    // Two of them write their own line for everybody.
    if (venue && !ctx.db.by('audit', 'action', method).some((row) => row.at === ctx.at && row.target.id === venueId)) auditVenue(ctx, method, venue);
    return result;
  };
}

export const biz: Handlers = {
  ...seen,
  ...Object.fromEntries(Object.entries({ ...card, ...day, ...promo, ...events, ...orders, ...bizLetters, ...team }).map(([method, work]) => [method, watched(method as MethodName, work as never)])),
};
