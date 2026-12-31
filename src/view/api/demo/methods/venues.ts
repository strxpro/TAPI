/** How a person gets a venue. Everything that happens inside a venue is in part two. */
import { BOOKING, COUNTRIES, LIMITS, TERMS, TEXT, VENUE_KINDS } from '../../../config/business';
import { cleanNip } from '../../../config/nip';
import type { LatLng, TownRef, VenueApplication, VenueProof, WeekHours } from '../../contract';
import { cleanCode } from '../../contract';
import { FIRST_TOWN, townRef } from '../../towns/first';
import {
  Check, fail, forUsers, newCode, newId, notFound, overLimit, plain, type Ctx, type Handlers, type UserCtx,
} from '../context';
import type { VenueRow } from '../schema';
import { DAY, isTime, iso } from '../time';
import { attach } from '../rules/files';
import { EMPTY_WEEK } from '../rules/hours';
import { notifyTeam } from '../rules/notify';
import { memberOf, needFlag } from '../rules/people';
import { bizVenue, bizVenueRef, distanceM, isPublic, publicVenues, venueContact } from '../rules/venues';
import { townAt } from '../towns';
import { enqueue } from './reviews';
import { guardCodes, wrongCode } from './tap';

export const NOTIFY_ALL = { bookings: true, reviews: true, weeklyReport: true, taps: false, hints: true, orders: true };

/** Checks a week and returns only what the contract knows. */
export function checkWeek(check: Check, field: string, week: WeekHours): WeekHours {
  const clean: WeekHours = { ...EMPTY_WEEK };
  for (const day of [1, 2, 3, 4, 5, 6, 7] as const) {
    const ranges = week?.[day];
    if (!Array.isArray(ranges)) check.add(`${field}.${day}`, 'required');
    else if (ranges.length > 3) check.add(`${field}.${day}`, 'too_big');
    else if (ranges.some((range) => !isTime(range?.open) || !isTime(range?.close))) check.add(`${field}.${day}`, 'format');
    else clean[day] = ranges.map(({ open, close }) => ({ open, close })).sort((a, b) => (a.open < b.open ? -1 : 1));
  }
  return clean;
}

/** The town of the pin. A pin in no country of ours, or far from every town, is `lat: unknown`. */
export function checkPin(check: Check, { lat, lng }: LatLng): TownRef | null {
  let whole = true;
  for (const [field, value] of [['lat', lat], ['lng', lng]] as const) {
    if (typeof value === 'number' && Number.isFinite(value)) continue;
    check.add(field, value === undefined || value === null ? 'required' : 'format');
    whole = false;
  }
  if (!whole) return null;
  const inside = Object.values(COUNTRIES).some(({ bounds: [south, west, north, east] }) => lat >= south && lat <= north && lng >= west && lng <= east);
  const town = inside ? townAt({ lat, lng }) : null;
  if (!town) check.add('lat', 'unknown');
  return town && townRef(town);
}
/** What a venue has from the place it stands in. */
export const standing = (town: TownRef): Pick<VenueRow, 'town' | 'timezone'> => ({ town, timezone: COUNTRIES[town.country].timezone });
export const standingAt = (pin: LatLng): Pick<VenueRow, 'town' | 'timezone'> => standing(townRef(townAt(pin) ?? FIRST_TOWN));

export function checkApplication(ctx: UserCtx, args: { termsVersion: string; phone: string; message: string; document?: string; nip?: string; proofBy?: VenueProof }): VenueApplication {
  const check = new Check();
  const phone = check.phone('phone', args.phone, true) ?? '';
  const message = check.text('message', args.message, TEXT.report);
  const typed = check.text('nip', args.nip, 20);
  const nip = typed ? cleanNip(typed) : null;
  if (typed && nip === null) check.add('nip', 'format');
  const proofBy = args.proofBy ?? null;
  if (proofBy !== null) check.oneOf('proofBy', proofBy, ['document', 'phone', 'visit']);
  if (proofBy === 'document' && args.document === undefined) check.add('document', 'required');
  check.done();
  if (args.termsVersion !== TERMS.biz) fail('conflict', { reason: 'changed', id: null });
  const document = args.document === undefined ? null : attach(ctx, 'document', args.document, 'document').ref;
  ctx.me = ctx.db.patch('people', ctx.me.id, { bizTerms: args.termsVersion });
  return { phone, message, document, nip, proofBy };
}

/** A public venue with this name already standing here. */
export function duplicateOf(ctx: Ctx, name: string, pin: LatLng): VenueRow | undefined {
  const words = plain(name).replace(/[^a-z0-9]+/g, '');
  return publicVenues(ctx).find((venue) => plain(venue.name).replace(/[^a-z0-9]+/g, '') === words && distanceM(venue, pin) <= 300);
}

export function newSlug(ctx: Ctx, name: string): string {
  const base = plain(name).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'lokal';
  for (let n = 1; ; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (!ctx.db.by('venues', 'slug', slug).length) return slug;
  }
}

/** A venue with a code to print from the first day. */
export function newVenue(
  ctx: Ctx, args: { name: string; kind: VenueRow['kind']; address: string; lat: number; lng: number; phone: string | null; week: WeekHours; status: 'draft' | 'verified'; town: TownRef | null },
): VenueRow {
  const nothing = { pl: '', en: '', it: '' };
  const venue = ctx.db.put('venues', {
    id: newId(ctx), slug: newSlug(ctx, args.name), name: args.name, kind: args.kind, tagline: nothing, about: nothing, address: args.address, district: null,
    lat: args.lat, lng: args.lng, ...standing(args.town ?? townRef(FIRST_TOWN)), phone: args.phone, links: { website: null, instagram: null, facebook: null, googleReview: null },
    priceLevel: null, moods: [], photos: [], week: args.week, exceptions: [], closedOn: null, hidden: false, status: args.status, inReview: false, statement: null,
    application: null, pendingChange: null, booking: { ...BOOKING.settings }, plan: 'base', planBy: null, planUntil: null, monthGrosze: 0, trialUsedAt: null,
    remindedOf: null, founderUntil: null, createdAt: ctx.at, publicSince: args.status === 'verified' ? ctx.at : null, removedAt: null,
  });
  ctx.db.put('stands', { id: newId(ctx), venueId: venue.id, type: 'qr', code: standCode(ctx), active: true, lastTapAt: null, orderId: null });
  return venue;
}
export const standCode = (ctx: Ctx): string =>
  newCode(ctx, 8, (code) => ctx.db.by('stands', 'code', code).length > 0);

const REFUSAL_SHOWN_DAYS = 30;

export const venues: Handlers = {
  ...forUsers({
    'biz.venues.mine': (ctx) =>
      [...ctx.db.by('members', 'personId', ctx.me.id)]
        .filter((row) => row.access !== 'refused' || (row.decidedAt ?? '') > iso(ctx.now - REFUSAL_SHOWN_DAYS * DAY))
        .sort((a, b) => (a.since < b.since ? -1 : 1))
        .flatMap((row) => {
          const venue = ctx.db.get('venues', row.venueId);
          return venue && venue.removedAt === null ? [bizVenueRef(ctx, venue, row.role, row.access)] : [];
        }),

    'biz.venues.search'(ctx, { q }) {
      const words = plain(String(q ?? '').slice(0, 100)).split(/\s+/).filter(Boolean);
      if (!words.length) return [];
      return publicVenues(ctx)
        .filter((venue) => words.every((word) => plain(`${venue.name} ${venue.address}`).includes(word)))
        .slice(0, 20)
        .map((venue) => {
          const members = ctx.db.by('members', 'venueId', venue.id);
          return { ...venueContact(venue), claimable: !members.some((row) => (row.access === 'active' && row.role === 'owner') || (row.personId === ctx.me.id && row.access !== 'refused')) };
        });
    },

    'biz.venues.create'(ctx, args) {
      needFlag(ctx, 'biz_signup');
      const check = new Check();
      const name = check.text('name', args.name, TEXT.venueName, { required: true });
      const address = check.text('address', args.address, TEXT.address, { required: true });
      check.oneOf('kind', args.kind, Object.keys(VENUE_KINDS));
      const town = checkPin(check, args);
      const phone = check.phone('phone', args.phone);
      const week = args.week === undefined ? EMPTY_WEEK : checkWeek(check, 'week', args.week);
      check.done();
      const mine = ctx.db.by('members', 'personId', ctx.me.id).filter((row) => row.access === 'active' && row.role === 'owner' && ctx.db.get('venues', row.venueId)?.removedAt === null);
      if (mine.length >= LIMITS.venuesPerPerson) return overLimit('venues', LIMITS.venuesPerPerson);
      const same = args.notDuplicate ? undefined : duplicateOf(ctx, name, args);
      if (same) return fail('conflict', { reason: 'duplicate_venue', id: same.id });
      const venue = newVenue(ctx, { name, kind: args.kind, address, lat: args.lat, lng: args.lng, phone, week, status: 'draft', town });
      ctx.db.put('members', {
        id: newId(ctx), venueId: venue.id, personId: ctx.me.id, role: 'owner', access: 'active', since: ctx.at, decidedAt: null, application: null, notify: { ...NOTIFY_ALL },
      });
      return bizVenue(ctx, venue, 'owner');
    },

    'biz.venues.claim'(ctx, { venueId, ...application }) {
      needFlag(ctx, 'biz_signup');
      const venue = ctx.db.get('venues', venueId);
      if (!venue || !isPublic(venue)) return notFound();
      const members = ctx.db.by('members', 'venueId', venue.id);
      const waiting = members.find((row) => row.personId === ctx.me.id && row.access === 'waiting');
      if (waiting) return fail('conflict', { reason: 'already_open', id: waiting.id });
      if (members.some((row) => row.access === 'active' && row.role === 'owner')) return fail('conflict', { reason: 'already_claimed', id: venue.id });
      const contact = checkApplication(ctx, application);
      const refused = members.find((row) => row.personId === ctx.me.id && row.access === 'refused');
      const row = ctx.db.put('members', {
        id: refused?.id ?? newId(ctx), venueId: venue.id, personId: ctx.me.id, role: 'owner', access: 'waiting', since: ctx.at, decidedAt: null, application: contact, notify: { ...NOTIFY_ALL },
      });
      enqueue(ctx, 'venue_claim', row.id);
      return bizVenueRef(ctx, venue, 'owner', 'waiting');
    },

    'biz.team.join'(ctx, { code }) {
      guardCodes(ctx);
      const invite = ctx.db.by('teamInvites', 'code', cleanCode(String(code)))[0];
      const venue = invite ? ctx.db.get('venues', invite.venueId) : undefined;
      if (!invite || !venue || venue.removedAt !== null) return wrongCode(ctx);
      if (memberOf(ctx, venue.id, ctx.me.id)) return fail('conflict', { reason: 'already_member', id: venue.id });
      if (invite.usedAt !== null || invite.expiresAt <= ctx.at) return fail('expired', { at: invite.usedAt ?? invite.expiresAt });
      ctx.db.patch('teamInvites', invite.id, { usedAt: ctx.at });
      notifyTeam(ctx, venue, {
        kind: 'biz_team_joined', link: { to: 'biz_team', venueId: venue.id }, vars: { name: ctx.me.name.split(/\s+/)[0] ?? '', venue: venue.name },
      }, true);
      ctx.db.put('members', {
        id: newId(ctx), venueId: venue.id, personId: ctx.me.id, role: invite.role, access: 'active', since: ctx.at, decidedAt: null, application: null, notify: { ...NOTIFY_ALL },
      });
      return bizVenueRef(ctx, venue, invite.role);
    },
  }),
};
