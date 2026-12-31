/** Things that happen by themselves. Each may run twice without harm. They run before every call, so an answer is never out of date. */
import { FRIENDS, LIMITS, RENEWAL, TRIAL } from '../../config/business';
import type { Ctx } from './context';
import { ADMIN_JOBS } from './methods/admin.jobs';
import { eraseDue } from './rules/account';
import { expireBookings, forgetContacts, remindBookings } from './rules/bookings';
import { expireCoupons } from './rules/coupons';
import { notifyTeam, shortDate } from './rules/notify';
import { sweepFiles } from './rules/files';
import { tendAsks } from './rules/friends';
import { tendCapsules } from './rules/capsules';
import { tendGroups } from './rules/groups';
import { tendLetters } from './rules/letters';
import { tendLife } from './rules/life';
import { tendMoments } from './rules/moments';
import { tendMessages, tendRooms } from './rules/rooms';
import { tendCards } from './rules/talks';
import { forgetNews, remindEvents, tellCurious, tellFollowers, tellTowns } from './rules/town';
import { DAY, HOUR, iso, ms } from './time';

/** Trials and paid periods: a word five days before, unless the owner said „nie przedłużaj”, then back to BASE. */
function tendPlans(ctx: Ctx): void {
  for (const venue of ctx.db.all('venues')) {
    if (venue.plan === 'base' || venue.planUntil === null || venue.removedAt !== null) continue;
    const trial = venue.planBy === 'trial';
    const until = venue.planUntil;
    const vars = (locale: 'pl' | 'en' | 'it') => ({ venue: venue.name, plan: venue.plan.toUpperCase(), date: shortDate(ms(until), locale, venue.timezone, ctx.now) });
    const link = { to: 'biz_plan', venueId: venue.id } as const;
    if (until <= ctx.at) {
      ctx.db.patch('venues', venue.id, { plan: 'base', planBy: null, planUntil: null, monthGrosze: 0 });
      notifyTeam(ctx, venue, { kind: trial ? 'biz_trial_ended' : 'biz_plan_ended', link, vars, at: until }, true);
    } else if (venue.remindedOf !== until && (trial || venue.renew !== false) && ms(until) - (trial ? TRIAL : RENEWAL).remindDaysBefore * DAY <= ctx.now) {
      ctx.db.patch('venues', venue.id, { remindedOf: until });
      notifyTeam(ctx, venue, { kind: trial ? 'biz_trial_ending' : 'biz_plan_ending', link, vars }, true);
    }
  }
}

/** Keys of repeated calls live a day, attempts as long as the longest limit that counts them. */
function sweep(ctx: Ctx): void {
  const onceBefore = iso(ctx.now - LIMITS.onceHours * HOUR);
  for (const row of ctx.db.all('once')) if (row.at < onceBefore) ctx.db.remove('once', row.id);
  const dayAgo = iso(ctx.now - DAY);
  for (const row of ctx.db.all('attempts')) if (row.at < dayAgo) ctx.db.remove('attempts', row.id);
  for (const row of ctx.db.all('uploads')) if (!row.used && row.at < dayAgo) ctx.db.remove('uploads', row.id);
  for (const row of ctx.db.all('handles')) if (row.until <= ctx.at) ctx.db.remove('handles', row.id);
  const askedBefore = iso(ctx.now - FRIENDS.askDays * DAY);
  for (const row of ctx.db.all('friendAsks')) if (row.at <= askedBefore) ctx.db.remove('friendAsks', row.id);
  sweepFiles(ctx);
}

export const JOBS: ((ctx: Ctx) => void)[] = [expireCoupons, expireBookings, remindBookings, remindEvents, tellFollowers, tellTowns, tellCurious, forgetNews, tendRooms, tendLife, tendLetters, tendMessages, tendMoments, tendCards, tendCapsules, tendGroups, tendAsks, tendPlans, eraseDue, forgetContacts, ...ADMIN_JOBS, sweep];

export const tick = (ctx: Ctx): void => JOBS.forEach((job) => job(ctx));
