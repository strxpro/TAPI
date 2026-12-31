/** Events: the same rules for a venue and for the city. */
import type { CityEventInput, EventInput, NewPhoto, TownRef } from '../../contract';
import { EVENT_KINDS, LIMITS, TEXT } from '../../../config/business';
import { Check, forUsers, newId, notAllowed, notFound, overLimit, page, type Ctx, type Handlers, type UserCtx } from '../context';
import type { EventRow, VenueRow } from '../schema';
import { DAY, isIso, ms } from '../time';
import { notify, shortDate } from '../rules/notify';
import { eventDetail, eventEnd, limitsOf } from '../rules/venues';
import { checkLink, eventsAhead, newPhoto, refuseAlcohol, venueOf } from './biz.shared';
import { checkPin } from './venues';

type EventBody = Omit<EventInput, 'cover'> & { cover?: NewPhoto | null };
export type CityEventBody = Omit<CityEventInput, 'cover'> & { cover?: NewPhoto | null };

/** Whoever saved the event hears that it will not happen. */
export function tellSavers(ctx: Ctx, event: EventRow): void {
  const venue = event.venueId === null ? undefined : ctx.db.get('venues', event.venueId);
  for (const save of ctx.db.by('saves', 'thingId', event.id)) {
    if (save.type !== 'event') continue;
    notify(ctx, {
      to: save.personId, kind: 'event_cancelled', link: { to: 'event', eventId: event.id },
      vars: (locale) => ({ event: event.title[locale] || event.title.pl, place: event.place?.name ?? venue?.name ?? '', date: shortDate(ms(event.startsAt), locale, venue?.timezone, ctx.now) }),
    });
  }
}

/** `venue: null` = an event of the city. */
export function saveEvent(ctx: UserCtx, venue: VenueRow | null, id: string | undefined, body: EventBody, place: CityEventInput['place'] | null): EventRow {
  const old = id === undefined ? undefined : ctx.db.get('events', id);
  if (id !== undefined && (!old || old.removedAt !== null || old.venueId !== (venue?.id ?? null))) return notFound();
  const input = body ?? ({} as EventBody);
  const check = new Check();
  const title = check.l10n('title', input.title, TEXT.eventTitle, true);
  const about = check.l10n('about', input.about, TEXT.eventAbout);
  check.oneOf('kind', input.kind, Object.keys(EVENT_KINDS));
  if (!isIso(input.startsAt)) check.add('startsAt', input.startsAt ? 'format' : 'required');
  else if (ms(input.startsAt) <= ctx.now && input.startsAt !== old?.startsAt) check.add('startsAt', 'in_past');
  else if (ms(input.startsAt) > ctx.now + LIMITS.eventDaysAhead * DAY) check.add('startsAt', 'too_far_ahead');
  const endsAt = input.endsAt ?? null;
  if (endsAt !== null) {
    if (!isIso(endsAt)) check.add('endsAt', 'format');
    else if (isIso(input.startsAt) && ms(endsAt) <= ms(input.startsAt)) check.add('endsAt', 'too_small');
  }
  const priceGrosze = input.priceGrosze === null || input.priceGrosze === undefined ? null : check.int('priceGrosze', input.priceGrosze, 0, 10_000_000);
  const ticketUrl = checkLink(check, 'ticketUrl', input.ticketUrl);
  let where: EventRow['place'] = null;
  let town: TownRef | null = null;
  if (!venue) {
    where = {
      name: check.text('place.name', place?.name, TEXT.venueName, { required: true }), address: check.text('place.address', place?.address, TEXT.address, { required: true }),
      lat: place?.lat ?? NaN, lng: place?.lng ?? NaN,
    };
    town = checkPin(check, where);
  }
  check.done();
  refuseAlcohol({ title, about });
  if (old?.cancelled) return notAllowed('state');
  if (venue) {
    if (venue.status === 'suspended') return notAllowed('state');
    const max = limitsOf(ctx, venue).upcomingEvents;
    if (max === 0) return notAllowed('plan');
    if (eventsAhead(ctx, venue.id).filter((event) => event.id !== old?.id).length >= max) return overLimit('events', max);
  }
  return ctx.db.put('events', {
    id: old?.id ?? newId(ctx), venueId: venue?.id ?? null, title, about, kind: input.kind, startsAt: input.startsAt, endsAt, priceGrosze, ticketUrl,
    cover: newPhoto(ctx, 'cover', input.cover, 'event', old?.cover ?? null), place: where, ...(town && { town }), cancelled: false, createdAt: old?.createdAt ?? ctx.at, removedAt: null,
  });
}

export function cancelEvent(ctx: Ctx, event: EventRow | undefined): EventRow {
  if (!event || event.removedAt !== null) return notFound();
  if (event.cancelled) return event;
  if (eventEnd(event) <= ctx.now) return notAllowed('state');
  tellSavers(ctx, event);
  return ctx.db.patch('events', event.id, { cancelled: true });
}

/** Coming ones first come first, past ones from the latest. */
export function sortEvents(ctx: Ctx, rows: readonly EventRow[], when: 'upcoming' | 'past'): EventRow[] {
  const check = new Check();
  check.oneOf('when', when, ['upcoming', 'past']);
  check.done();
  const ahead = when === 'upcoming';
  return rows
    .filter((event) => event.removedAt === null && eventEnd(event) > ctx.now === ahead)
    .sort((a, b) => (a.startsAt === b.startsAt ? (a.id < b.id ? -1 : 1) : (a.startsAt < b.startsAt ? -1 : 1) * (ahead ? 1 : -1)));
}

export const events: Handlers = forUsers({
  'biz.events.list': (ctx, args) => page(sortEvents(ctx, ctx.db.by('events', 'venueId', args.venueId), args.when), args, (row) => row.id, (row) => eventDetail(ctx, row)),
  'biz.events.save': (ctx, { venueId, eventId, event }) => eventDetail(ctx, saveEvent(ctx, venueOf(ctx, { venueId }), eventId, event, null)),
  'biz.events.cancel'(ctx, { venueId, eventId }) {
    const event = ctx.db.get('events', eventId);
    return eventDetail(ctx, cancelEvent(ctx, event?.venueId === venueId ? event : undefined));
  },
});
