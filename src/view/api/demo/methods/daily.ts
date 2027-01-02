import type { Daily } from '../../contract';
import { TERMS } from '../../../config/business';
import { Check, notAllowed, type Ctx, type Handlers, type UserCtx } from '../context';
import { dailyView, guestPoints, openDaily } from '../rules/daily';
import { checkTown } from '../towns';

const signedIn = (ctx: Ctx): ctx is UserCtx => ctx.me !== null;

export const daily: Handlers = {
  'daily.get'(ctx, args): Daily {
    const check = new Check();
    checkTown(check, args.town);
    check.done();
    return dailyView(ctx);
  },
  'daily.open'(ctx, args): Daily {
    const check = new Check();
    const town = checkTown(check, args.town);
    if (args.guest !== undefined) check.oneOf('guest', args.guest, [true, false]);
    check.done();
    if (signedIn(ctx)) {
      // The method is open to strangers, but an account goes through the same door as with coupons and taps.
      if (ctx.me.blocked) notAllowed('blocked');
      if (ctx.me.terms !== TERMS.guest) notAllowed('terms');
      openDaily(ctx, town ?? ctx.me.town ?? null, args.guest === true);
    }
    const view = dailyView(ctx);
    return ctx.me ? view : { ...view, prize: { kind: 'points', points: guestPoints(view.date) }, done: 1 };
  },
};
