/** Every handler of the demo in one table. A method written twice is a mistake that must not start. */
import { METHODS, type MethodName } from '../contract';
import type { Handlers } from './context';
import { bookings } from './methods/bookings';
import { city } from './methods/city';
import { capsules } from './methods/capsules';
import { circle } from './methods/circle';
import { coupons } from './methods/coupons';
import { daily } from './methods/daily';
import { usage } from './methods/usage';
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

function merge(all: Handlers, ...groups: readonly Handlers[]): Handlers {
  for (const group of groups) {
    for (const method of Object.keys(group)) if (method in all) throw new Error(`demo: ${method} has two handlers`);
    Object.assign(all, group);
  }
  return all;
}

/** What a guest may ask for. The handlers of the panels join them in `openPanel`. */
export const handlers: Handlers = merge({}, session, city, town, tap, coupons, daily, bookings, plans, friends, circle, pages, moments, capsules, groups, me, wishes, talks, reviews, letters, venues, usage);

let opening: Promise<unknown> | null = null;
/** The venue's side and the admin's are a quarter of the demo: they are read when somebody walks in there. */
export const openPanel = (): Promise<unknown> =>
  (opening ??= import('./methods/panel').then(
    ({ panel }) => merge(handlers, ...panel),
    (error: unknown) => {
      opening = null;
      throw error;
    },
  ));

export async function unwritten(): Promise<MethodName[]> {
  await openPanel();
  return (Object.keys(METHODS) as MethodName[]).filter((method) => !handlers[method]);
}
