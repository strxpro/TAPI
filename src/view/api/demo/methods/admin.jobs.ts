/** What happens by itself on the side of the business and the admin. Each may run twice without harm. */
import type { Ctx } from '../context';
import { addDays, instant, iso, mondayOf, ms, dateOf } from '../time';
import { isPublic } from '../rules/venues';
import { notifyTeam } from '../rules/notify';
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

export const ADMIN_JOBS: ((ctx: Ctx) => void)[] = [settleDecisions, sendDue, weeklyReports];
