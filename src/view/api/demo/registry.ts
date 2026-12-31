/** Every handler of the demo in one table. A method written twice is a mistake that must not start. */
import { METHODS, type MethodName } from '../contract';
import type { Handlers } from './context';
import { admin } from './methods/admin';
import { biz } from './methods/biz';
import { bookings } from './methods/bookings';
import { city } from './methods/city';
import { capsules } from './methods/capsules';
import { circle } from './methods/circle';
import { coupons } from './methods/coupons';
import { friends } from './methods/friends';
import { groups } from './methods/groups';
import { letters } from './methods/letters';
import { me, wishes } from './methods/me';
import { moments } from './methods/moments';
import { pages } from './methods/page';
import { plans } from './methods/plans';
import { reviews } from './methods/reviews';
import { session } from './methods/session';
import { talks } from './methods/talks';
import { tap } from './methods/tap';
import { town } from './methods/town';
import { venues } from './methods/venues';

function merge(...groups: Handlers[]): Handlers {
  const all: Handlers = {};
  for (const group of groups) {
    for (const method of Object.keys(group)) if (method in all) throw new Error(`demo: ${method} has two handlers`);
    Object.assign(all, group);
  }
  return all;
}

export const handlers: Handlers = merge(session, city, town, tap, coupons, bookings, plans, friends, circle, pages, moments, capsules, groups, me, wishes, talks, reviews, letters, venues, biz, admin);

export const unwritten = (): MethodName[] => (Object.keys(METHODS) as MethodName[]).filter((method) => !handlers[method]);
