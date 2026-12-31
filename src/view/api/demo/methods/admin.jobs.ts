/** What happens by itself on the side of the business and the admin. Each may run twice without harm. */
import { LIMITS } from '../../../config/business';
import type { Ctx } from '../context';
import { DAY, MINUTE, addDays, instant, iso, mondayOf, ms, dateOf } from '../time';
import { isPublic, limitsOf } from '../rules/venues';
import { bizPrefsOf, notify, notifyTeam } from '../rules/notify';
import { settleDecisions } from './admin.queue';
import { sendDue } from './admin.city';
import { activeMembers, guestsIn, tapsOf } from './biz.shared';

const REPORT_AT = '10:00';

/** On Monday at ten: the seven days that ended on Sunday. A phone that slept until Thursday gets it with Monday's date. */
export function weeklyReports(ctx: Ctx): void {
  for (const venue of ctx.db.all('venues')) {
    if (!isPublic(venue)) continue;
    const monday = mondayOf(dateOf(ctx.now, venue.timezone));
    const at = instant(monday, REPORT_AT, venue.timezone);
    if (at > ctx.now || venue.reportedWeek === monday) continue;
    // Sample venues without a real person have nobody to write to.
    if (!activeMembers(ctx, venue.id).some(({ personId, since }) => ms(since) < at && ctx.db.get('people', personId)?.demo === undefined && ctx.db.get('people', personId))) continue;
    const from = iso(instant(addDays(monday, -7), '05:00', venue.timezone));
    const to = iso(instant(monday, '05:00', venue.timezone));
    const taps = tapsOf(ctx, venue.id).filter((tap) => tap.at >= from && tap.at < to);
    const coupons = ctx.db.by('claims', 'venueId', venue.id).filter(({ usedAt }) => usedAt !== null && usedAt >= from && usedAt < to).length;
    ctx.db.patch('venues', venue.id, { reportedWeek: monday });
    notifyTeam(ctx, venue, {
      kind: 'biz_weekly_report', link: { to: 'biz_results', venueId: venue.id }, at: iso(at), vars: { venue: venue.name, taps: taps.length, coupons, newGuests: guestsIn(taps).new },
    });
  }
}

/** On the first at ten: the month that has just ended, for plans that can open it in results. More than a week late says nothing. */
export function monthReports(ctx: Ctx): void {
  for (const venue of ctx.db.all('venues')) {
    if (!isPublic(venue) || limitsOf(ctx, venue).resultsDays < 31) continue;
    const month = `${dateOf(ctx.now, venue.timezone).slice(0, 7)}-01`;
    const at = instant(month, REPORT_AT, venue.timezone);
    if (at > ctx.now || at < ctx.now - 7 * DAY || venue.reportedMonth === month) continue;
    if (!activeMembers(ctx, venue.id).some(({ personId, since }) => ms(since) < at && ctx.db.get('people', personId)?.demo === undefined && ctx.db.get('people', personId))) continue;
    const from = iso(instant(`${addDays(month, -1).slice(0, 7)}-01`, '05:00', venue.timezone));
    const to = iso(instant(month, '05:00', venue.timezone));
    const taps = tapsOf(ctx, venue.id).filter((tap) => tap.at >= from && tap.at < to);
    const coupons = ctx.db.by('claims', 'venueId', venue.id).filter(({ usedAt }) => usedAt !== null && usedAt >= from && usedAt < to).length;
    ctx.db.patch('venues', venue.id, { reportedMonth: month });
    notifyTeam(ctx, venue, {
      kind: 'biz_month_report', link: { to: 'biz_results', venueId: venue.id }, at: iso(at), vars: { venue: venue.name, taps: taps.length, coupons, newGuests: guestsIn(taps).new },
    });
  }
}

/** Taps for those who asked for them: the first one at once, the next ones together, never more often than every `LIMITS.tapsDigestMin`. */
export function tapsDigest(ctx: Ctx): void {
  for (const row of ctx.db.all('members')) {
    if (row.access !== 'active' || !bizPrefsOf(row).taps) continue;
    const since = row.toldTapsAt ?? row.since;
    const venue = ctx.db.get('venues', row.venueId);
    if (!venue || venue.removedAt !== null || ms(since) + LIMITS.tapsDigestMin * MINUTE > ctx.now) continue;
    const taps = tapsOf(ctx, venue.id).filter(({ at }) => at > since && at <= ctx.at);
    if (!taps.length) continue;
    const coupons = ctx.db.by('claims', 'venueId', venue.id).filter(({ createdAt }) => createdAt > since && createdAt <= ctx.at).length;
    ctx.db.patch('members', row.id, { toldTapsAt: ctx.at });
    notify(ctx, {
      to: row.personId, venueId: venue.id, kind: 'biz_taps', link: { to: 'biz_today', venueId: venue.id },
      vars: { venue: venue.name, taps: taps.length, newGuests: guestsIn(taps).new, coupons },
    });
  }
}

export const ADMIN_JOBS: ((ctx: Ctx) => void)[] = [settleDecisions, sendDue, weeklyReports, monthReports, tapsDigest];
