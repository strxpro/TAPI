/** What the admin has set going and what happens by itself later: messages of settled decisions and those written for an hour. */
import type { Audience, BroadcastTopic } from '../../contract';
import type { Ctx } from '../context';
import type { BroadcastRow, PersonRow } from '../schema';
import { DAY, ms } from '../time';
import { notify } from '../rules/notify';
import { isAsleep } from '../rules/people';
import type { Mail } from './admin.shared';

/** Messages of decisions that nobody took back. */
export function settleDecisions(ctx: Ctx): void {
  for (const row of ctx.db.by('decisions', 'settled', false)) {
    if (row.undoUntil > ctx.at) continue;
    for (const mail of row.after as Mail[]) notify(ctx, { ...mail, at: row.undoUntil });
    ctx.db.patch('decisions', row.id, { settled: true, before: [], after: [] });
  }
}

/** Nobody without the consent is ever counted, not even as a number. */
export function reached(ctx: Ctx, { locales, interests, visitedVenueId, quietDays }: Audience, topic: BroadcastTopic): PersonRow[] {
  return ctx.db.all('people').filter((person) => {
    if (!(topic === 'news' ? person.notify.news : person.offersConsent) || person.blocked || person.terms === null || isAsleep(person)) return false;
    if (locales && !locales.includes(person.locale)) return false;
    if (interests && !interests.some((one) => person.interests.includes(one))) return false;
    const taps = ctx.db.by('taps', 'personId', person.id).filter(({ test }) => !test);
    if (visitedVenueId && !taps.some(({ venueId }) => venueId === visitedVenueId)) return false;
    return quietDays === undefined || !taps.some(({ at }) => ms(at) > ctx.now - quietDays * DAY);
  });
}
export const withPhone = (ctx: Ctx, people: readonly PersonRow[]): number => people.filter(({ id }) => ctx.db.by('push', 'personId', id).length > 0).length;

export function deliver(ctx: Ctx, row: BroadcastRow): BroadcastRow {
  const topic = row.topic ?? 'offers';
  const people = reached(ctx, row.audience, topic);
  for (const person of people) {
    const sent = notify(ctx, {
      to: person.id, kind: topic === 'news' ? 'news' : 'broadcast', link: row.link,
      vars: (locale) => ({ title: row.title[locale] || row.title.pl, body: row.body[locale] || row.body.pl }), at: row.sendAt,
    });
    if (sent) ctx.db.patch('notifications', sent.id, { broadcastId: row.id });
  }
  return ctx.db.patch('broadcasts', row.id, { status: 'sent', people: people.length, pushes: withPhone(ctx, people) });
}
export function sendDue(ctx: Ctx): void {
  for (const row of ctx.db.by('broadcasts', 'status', 'scheduled')) if (row.sendAt <= ctx.at) deliver(ctx, row);
}
