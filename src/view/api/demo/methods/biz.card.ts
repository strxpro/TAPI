/** The card of the venue: getting it checked, data, hours, photos and the menu. */
import type { HoursException, Id, MenuItem, MenuItemInput, MenuSection, VenuePatch } from '../../contract';
import { ALLERGENS, LIMITS, LINK_HOSTS, LOGO, MOODS, TEXT, TRAIT, TRAITS, VENUE_KINDS, findAlcohol } from '../../../config/business';
import { Check, fail, forUsers, invalid, newId, notAllowed, notFound, overLimit, uniq, type Ctx, type Handlers, type UserCtx } from '../context';
import type { VenueRow } from '../schema';
import { isDate, dateOf, isTime, ms, workDayOf } from '../time';
import { bookingVars } from '../rules/bookings';
import { FORGET_PAPERS } from '../rules/account';
import { giveBack } from '../rules/coupons';
import { attachPhoto, withLook } from '../rules/files';
import { checkEmail } from './biz.orders';
import { hasHours } from '../rules/hours';
import { notify } from '../rules/notify';
import { bizVenue, limitsOf } from '../rules/venues';
import { enqueue } from './reviews';
import { checkApplication, checkPin, checkWeek, standingAt } from './venues';
import {
  auditVenue, checkLink, checkOverlaps, checkWeekOverlaps, closeMatters, eventsAhead, newPhoto, venueOf,
} from './biz.shared';
import { tellSavers } from './biz.events';
import { traitsOf } from './town';

const view = (ctx: Ctx, id: Id) => bizVenue(ctx, ctx.db.get('venues', id) ?? notFound(), ctx.role ?? 'owner');

/* ─── the menu ─── */

const MAX_PRICE = 10_000_000;
const DIETS = ['vegetarian', 'vegan', 'gluten_free', 'spicy'] as const;
const sectionsOf = (ctx: Ctx, venueId: Id): MenuSection[] => ctx.db.get('menus', venueId)?.sections ?? [];
/** Guests read on the card when the venue last looked after it. */
const edit = (ctx: Ctx, venueId: Id, patch: Partial<VenueRow>): VenueRow => ctx.db.patch('venues', venueId, { ...patch, updatedAt: ctx.at });
const saveMenu = (ctx: Ctx, venueId: Id, sections: MenuSection[]): MenuSection[] => {
  edit(ctx, venueId, {});
  return ctx.db.put('menus', { id: venueId, sections }).sections;
};
const itemCount = (sections: readonly MenuSection[]): number => sections.reduce((sum, { items }) => sum + items.length, 0);

function checkPrice(check: Check, field: string, value: unknown): number | null {
  return value === null || value === undefined ? null : check.int(field, value, 0, MAX_PRICE);
}

/** Everything about a dish but its photo. */
function checkItem(input: Omit<MenuItemInput, 'photo'>): Omit<MenuItem, 'id' | 'photo'> {
  const check = new Check();
  const name = check.l10n('name', input.name, TEXT.menuItem, true);
  const note = check.l10n('note', input.note, TEXT.menuNote);
  const priceGrosze = checkPrice(check, 'priceGrosze', input.priceGrosze);
  let discount: MenuItem['discount'] = null;
  if (input.discount) {
    const regularGrosze = check.int('discount.regularGrosze', input.discount.regularGrosze, 1, MAX_PRICE);
    const lowest30Grosze = check.int('discount.lowest30Grosze', input.discount.lowest30Grosze, 1, MAX_PRICE);
    if (priceGrosze === null) check.add('priceGrosze', 'required');
    else if (priceGrosze >= regularGrosze) check.add('priceGrosze', 'too_big');
    if (lowest30Grosze > regularGrosze) check.add('discount.lowest30Grosze', 'too_big');
    discount = { regularGrosze, lowest30Grosze };
  }
  const allergens = input.allergens ?? null;
  if (allergens !== null && (!Array.isArray(allergens) || allergens.some((one) => !(one in ALLERGENS)))) check.add('allergens', 'unknown');
  const diet = input.diet ?? [];
  if (!Array.isArray(diet) || diet.some((one) => !DIETS.includes(one))) check.add('diet', 'unknown');
  check.oneOf('available', input.available, [true, false]);
  check.oneOf('alcohol', input.alcohol, [true, false]);
  check.done();
  // Alcohol may stand in the menu, but nobody may make it look like a bargain.
  if (discount) {
    const words = findAlcohol([name.pl, name.en, name.it, note.pl, note.en, note.it].join(' · '));
    if (input.alcohol || words.length) fail('alcohol', { field: 'discount', words });
  }
  return { name, note, priceGrosze, discount, allergens: allergens && uniq(allergens), diet: uniq(diet), available: input.available, alcohol: input.alcohol };
}

/* ─── the card ─── */

function checkPatch(ctx: Ctx, venue: VenueRow, patch: VenuePatch): Partial<VenueRow> {
  const check = new Check();
  const change: Partial<VenueRow> = {};
  if (typeof patch !== 'object' || patch === null) check.add('patch', 'required');
  else {
    if (patch.name !== undefined) change.name = check.text('name', patch.name, TEXT.venueName, { required: true });
    if (patch.kind !== undefined) {
      check.oneOf('kind', patch.kind, Object.keys(VENUE_KINDS));
      change.kind = patch.kind;
    }
    if (patch.tagline !== undefined) change.tagline = check.l10n('tagline', patch.tagline, TEXT.tagline);
    if (patch.about !== undefined) change.about = check.l10n('about', patch.about, TEXT.about);
    if (patch.address !== undefined) change.address = check.text('address', patch.address, TEXT.address, { required: true });
    if (patch.district !== undefined) change.district = check.optional('district', patch.district, TEXT.personName);
    if (patch.lat !== undefined || patch.lng !== undefined) {
      const pin = { lat: patch.lat ?? venue.lat, lng: patch.lng ?? venue.lng };
      checkPin(check, pin);
      Object.assign(change, pin);
    }
    if (patch.phone !== undefined) change.phone = check.phone('phone', patch.phone);
    if (patch.email !== undefined) change.email = checkEmail(check, 'email', patch.email);
    if (patch.emailPublic !== undefined) {
      check.oneOf('emailPublic', patch.emailPublic, [true, false]);
      change.emailPublic = patch.emailPublic;
    }
    if (patch.links !== undefined) {
      const links = { ...venue.links };
      for (const key of ['website', 'instagram', 'facebook', 'googleReview', 'googleProfile'] as const) {
        if (patch.links[key] !== undefined) links[key] = checkLink(check, `links.${key}`, patch.links[key], key === 'website' ? [] : LINK_HOSTS[key]);
      }
      change.links = links;
    }
    if (patch.priceLevel !== undefined) {
      if (patch.priceLevel !== null) check.oneOf('priceLevel', patch.priceLevel, [1, 2, 3]);
      change.priceLevel = patch.priceLevel;
    }
    if (patch.moods !== undefined) {
      if (!Array.isArray(patch.moods) || patch.moods.some((mood) => !(mood in MOODS))) check.add('moods', 'unknown');
      else change.moods = uniq(patch.moods);
    }
    if (patch.traits !== undefined) {
      if (!Array.isArray(patch.traits)) check.add('traits', 'format');
      else if (patch.traits.some((trait) => !(trait in TRAITS))) check.add('traits', 'unknown');
      else if (uniq(patch.traits).length > TRAIT.max) check.add('traits', 'too_big');
      else change.traits = traitsOf(patch.traits);
    }
    if (patch.hue !== undefined) change.hue = patch.hue === null ? null : check.int('hue', patch.hue, 0, 359);
    if (patch.hidden !== undefined) {
      check.oneOf('hidden', patch.hidden, [true, false]);
      change.hidden = patch.hidden;
    }
  }
  check.done();
  return change;
}

const CHECKED = ['name', 'address', 'lat', 'lng'] as const;

/** Name, address and pin of a card that guests already see wait for the admin. */
function withPending(ctx: UserCtx, venue: VenueRow, change: Partial<VenueRow>): Partial<VenueRow> {
  const waits = (venue.status === 'verified' || venue.status === 'suspended') && !ctx.me.isAdmin;
  const old = venue.pendingChange ?? { name: null, address: null, lat: null, lng: null };
  const pending = { ...old };
  const now = { ...change };
  for (const key of CHECKED) {
    const value = change[key];
    if (value === undefined) continue;
    if (waits) {
      Object.assign(pending, { [key]: value === venue[key] ? null : value });
      delete now[key];
    } else Object.assign(pending, { [key]: null });
  }
  const any = CHECKED.some((key) => pending[key] !== null);
  if (!any) closeMatters(ctx, venue.id, ['venue_change']);
  else if (!ctx.db.by('queue', 'refId', venue.id).some((row) => row.open && row.kind === 'venue_change')) enqueue(ctx, 'venue_change', venue.id);
  return { ...now, ...(now.lat !== undefined && now.lng !== undefined && standingAt({ lat: now.lat, lng: now.lng })), pendingChange: any ? pending : null };
}

function checkExceptions(ctx: Ctx, venue: VenueRow, days: HoursException[]): HoursException[] {
  const check = new Check();
  if (!Array.isArray(days)) check.add('exceptions', 'required');
  else if (days.length > 60) check.add('exceptions', 'too_big');
  check.done();
  const seen = new Set<string>();
  const clean = days.map((day, i) => {
    const field = `exceptions.${i}`;
    if (!isDate(day?.date) || seen.has(day.date)) check.add(`${field}.date`, 'format');
    seen.add(day?.date);
    const ranges = Array.isArray(day?.ranges) ? day.ranges : [];
    if (!Array.isArray(day?.ranges) || ranges.some((range) => !isTime(range?.open) || !isTime(range?.close))) check.add(`${field}.ranges`, 'format');
    else if (ranges.length > 3) check.add(`${field}.ranges`, 'too_big');
    const sorted = ranges.map(({ open, close }) => ({ open, close })).sort((a, b) => (a.open < b.open ? -1 : 1));
    if (!check.fields[`${field}.ranges`]) checkOverlaps(check, `${field}.ranges`, sorted);
    return { date: day?.date, ranges: sorted, note: day?.note ? check.l10n(`${field}.note`, day.note, TEXT.tagline) : null };
  });
  check.done();
  const today = dateOf(ctx.now, venue.timezone);
  return clean.filter(({ date }) => date >= today).sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** Gone for good. What guests already hold is settled first. */
function closeVenue(ctx: Ctx, venue: VenueRow): void {
  const { db } = ctx;
  for (const row of db.by('bookings', 'venueId', venue.id)) {
    if ((row.status !== 'pending' && row.status !== 'confirmed') || ms(row.startsAt) <= ctx.now) continue;
    db.patch('bookings', row.id, { status: 'cancelled', cancelledBy: 'venue', changedAt: ctx.at });
    if (row.personId !== null) notify(ctx, { to: row.personId, kind: 'booking_cancelled', link: { to: 'booking', bookingId: row.id }, vars: bookingVars(row, venue) });
  }
  for (const claim of db.by('claims', 'venueId', venue.id)) {
    if (claim.status !== 'active') continue;
    giveBack(ctx, claim, 'cancelled', ctx.at);
    if (claim.personId !== null && claim.cost > 0) {
      notify(ctx, { to: claim.personId, kind: 'claim_refunded', link: { to: 'points' }, vars: (locale) => ({ points: claim.cost, offer: claim.title[locale] || claim.title.pl }) });
    }
  }
  for (const event of eventsAhead(ctx, venue.id)) tellSavers(ctx, event);
  for (const table of ['offers', 'events', 'stories'] as const) {
    for (const row of db.by(table, 'venueId', venue.id)) if (row.removedAt === null) db.patch(table, row.id, { removedAt: ctx.at });
  }
  for (const row of db.by('follows', 'venueId', venue.id)) db.remove('follows', row.id);
  for (const row of [...db.by('recommendations', 'venueId', venue.id), ...db.by('recommendations', 'otherId', venue.id)]) db.remove('recommendations', row.id);
  db.remove('menus', venue.id);
  for (const stand of db.by('stands', 'venueId', venue.id)) db.patch('stands', stand.id, { active: false });
  for (const invite of db.by('teamInvites', 'venueId', venue.id)) db.remove('teamInvites', invite.id);
  for (const order of db.by('standOrders', 'venueId', venue.id)) {
    if (order.status !== 'requested' && order.status !== 'accepted') continue;
    db.patch('standOrders', order.id, { status: 'cancelled', updatedAt: ctx.at });
    closeMatters(ctx, order.id, ['stand_order']);
  }
  for (const request of db.by('billing', 'venueId', venue.id)) {
    if (request.status !== 'open') continue;
    db.patch('billing', request.id, { status: 'cancelled' });
    closeMatters(ctx, request.id, ['billing']);
  }
  for (const member of db.by('members', 'venueId', venue.id)) {
    closeMatters(ctx, member.id, ['venue_claim']);
    db.remove('members', member.id);
  }
  for (const span of db.by('planSpans', 'venueId', venue.id)) if (span.endedAt === null && span.until > ctx.at) db.patch('planSpans', span.id, { endedAt: ctx.at });
  closeMatters(ctx, venue.id, ['venue', 'venue_change']);
  db.patch('venues', venue.id, {
    ...FORGET_PAPERS, removedAt: ctx.at, inReview: false, pendingChange: null, application: null, plan: 'base', planBy: null, planUntil: null, monthGrosze: 0,
  });
}

export const card: Handlers = forUsers({
  'biz.venues.submit'(ctx, { venueId, ...application }) {
    const venue = venueOf(ctx, { venueId });
    const open = ctx.db.by('queue', 'refId', venue.id).find((row) => row.open && row.kind === 'venue');
    if (open || venue.inReview || venue.status === 'pending') return fail('conflict', { reason: 'already_open', id: open?.id ?? null });
    if (venue.status === 'verified') return notAllowed('state');
    if (!hasHours(venue)) return fail('invalid', { fields: { week: 'required' } });
    const contact = checkApplication(ctx, application);
    const appeal = venue.status === 'suspended';
    ctx.db.patch('venues', venue.id, { application: contact, nip: contact.nip ?? venue.nip ?? null, inReview: true, ...(appeal ? {} : { status: 'pending', statement: null }) });
    enqueue(ctx, 'venue', venue.id);
    auditVenue(ctx, 'biz.venues.submit', venue);
    return view(ctx, venue.id);
  },
  'biz.venues.remove'(ctx, { venueId, confirmName }) {
    const venue = venueOf(ctx, { venueId });
    const same = (text: string) => text.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pl');
    if (typeof confirmName !== 'string' || !confirmName.trim()) return fail('invalid', { fields: { confirmName: 'required' } });
    if (same(confirmName) !== same(venue.name)) return fail('invalid', { fields: { confirmName: 'unknown' } });
    closeVenue(ctx, venue);
    auditVenue(ctx, 'biz.venues.remove', venue);
    return { ok: true };
  },

  'biz.venue.get': (ctx, { venueId }) => view(ctx, venueId),
  'biz.venue.update'(ctx, { venueId, patch }) {
    const venue = venueOf(ctx, { venueId });
    edit(ctx, venue.id, withPending(ctx, venue, checkPatch(ctx, venue, patch)));
    return view(ctx, venue.id);
  },
  'biz.hours.save'(ctx, { venueId, week, exceptions }) {
    const venue = venueOf(ctx, { venueId });
    const check = new Check();
    const clean = checkWeek(check, 'week', week);
    checkWeekOverlaps(check, 'week', clean);
    check.done();
    edit(ctx, venue.id, { week: clean, exceptions: checkExceptions(ctx, venue, exceptions) });
    return view(ctx, venue.id);
  },
  'biz.hours.setToday'(ctx, { venueId, closed }) {
    const venue = venueOf(ctx, { venueId });
    const check = new Check();
    check.oneOf('closed', closed, [true, false]);
    check.done();
    ctx.db.patch('venues', venue.id, { closedOn: closed ? workDayOf(ctx.now, venue.timezone) : null });
    return view(ctx, venue.id);
  },

  'biz.photos.add'(ctx, { venueId, photo }) {
    const venue = venueOf(ctx, { venueId });
    const max = limitsOf(ctx, venue).photos;
    if (venue.photos.length >= max) return overLimit('photos', max);
    return edit(ctx, venue.id, { photos: [...venue.photos, attachPhoto(ctx, 'photo', photo, 'venue')] }).photos;
  },
  'biz.photos.arrange'(ctx, { venueId, photoIds }) {
    const venue = venueOf(ctx, { venueId });
    if (!Array.isArray(photoIds)) return fail('invalid', { fields: { photoIds: 'required' } });
    const photos = photoIds.flatMap((id) => venue.photos.find((photo) => photo.id === id) ?? []);
    if (photos.length !== photoIds.length || new Set(photoIds).size !== photoIds.length) return fail('conflict', { reason: 'changed', id: null });
    return edit(ctx, venue.id, { photos }).photos;
  },
  'biz.logo.set'(ctx, { venueId, logo }) {
    const venue = venueOf(ctx, { venueId });
    if (logo === undefined) return invalid('logo', 'required');
    const old = venue.logo ?? null;
    if (logo !== null && logo.ref === old?.ref) return view(ctx, venue.id);
    const next = logo && attachPhoto(ctx, 'logo', logo, 'logo');
    if (next && (next.width !== next.height || next.width > LOGO.px)) return invalid('logo.ref', 'format');
    edit(ctx, venue.id, { logo: next });
    if (old) ctx.db.remove('uploads', old.ref);
    return view(ctx, venue.id);
  },
  'biz.photos.setLook'(ctx, { venueId, photoId, ...look }) {
    const venue = venueOf(ctx, { venueId });
    const old = venue.photos.find(({ id }) => id === photoId) ?? notFound();
    const photo = withLook(ctx, old, look);
    return edit(ctx, venue.id, { photos: venue.photos.map((one) => (one === old ? photo : one)) }).photos;
  },

  'biz.menu.get': (ctx, { venueId }) => sectionsOf(ctx, venueId),
  'biz.menu.saveSection'(ctx, { venueId, sectionId, name }) {
    const check = new Check();
    const words = check.l10n('name', name, TEXT.menuSection, true);
    const sections = sectionsOf(ctx, venueId);
    if (sectionId === undefined && sections.length >= LIMITS.menuItems) check.add('name', 'too_big');
    check.done();
    if (sectionId === undefined) return saveMenu(ctx, venueId, [...sections, { id: newId(ctx), name: words, items: [] }]);
    if (!sections.some(({ id }) => id === sectionId)) return notFound();
    return saveMenu(ctx, venueId, sections.map((section) => (section.id === sectionId ? { ...section, name: words } : section)));
  },
  'biz.menu.removeSection': (ctx, { venueId, sectionId }) => saveMenu(ctx, venueId, sectionsOf(ctx, venueId).filter(({ id }) => id !== sectionId)),
  'biz.menu.saveItem'(ctx, { venueId, sectionId, itemId, item }) {
    const sections = sectionsOf(ctx, venueId);
    const target = sections.find(({ id }) => id === sectionId);
    const old = itemId === undefined ? undefined : sections.flatMap(({ items }) => items).find(({ id }) => id === itemId);
    if (!target || (itemId !== undefined && !old)) return notFound();
    const clean = checkItem(item ?? ({} as typeof item));
    if (!old && itemCount(sections) >= LIMITS.menuItems) return overLimit('menu_items', LIMITS.menuItems);
    const row: MenuItem = { id: old?.id ?? newId(ctx), ...clean, photo: newPhoto(ctx, 'photo', item.photo, 'menu', old?.photo ?? null) };
    return saveMenu(ctx, venueId, sections.map((section) => {
      const stays = old !== undefined && section.id === sectionId && section.items.some(({ id }) => id === row.id);
      if (stays) return { ...section, items: section.items.map((one) => (one.id === row.id ? row : one)) };
      const items = section.items.filter(({ id }) => id !== row.id);
      return { ...section, items: section.id === sectionId ? [...items, row] : items };
    }));
  },
  'biz.menu.setAvailable'(ctx, { venueId, itemId, available }) {
    if (typeof available !== 'boolean') return fail('invalid', { fields: { available: 'format' } });
    const sections = sectionsOf(ctx, venueId);
    if (!sections.some(({ items }) => items.some(({ id }) => id === itemId))) return notFound();
    return saveMenu(ctx, venueId, sections.map((section) => ({ ...section, items: section.items.map((item) => (item.id === itemId ? { ...item, available } : item)) })));
  },
  'biz.menu.removeItem': (ctx, { venueId, itemId }) =>
    saveMenu(ctx, venueId, sectionsOf(ctx, venueId).map((section) => ({ ...section, items: section.items.filter(({ id }) => id !== itemId) }))),
  'biz.menu.arrange'(ctx, { venueId, sections: order }) {
    const sections = sectionsOf(ctx, venueId);
    if (!Array.isArray(order) || order.some((one) => !Array.isArray(one?.itemIds))) return fail('invalid', { fields: { sections: 'format' } });
    const items = new Map(sections.flatMap((section) => section.items.map((item) => [item.id, item] as const)));
    const sent = order.flatMap(({ itemIds }) => itemIds);
    const same = (ids: Id[], known: Id[]) => ids.length === known.length && new Set(ids).size === ids.length && ids.every((id) => known.includes(id));
    if (!same(order.map(({ id }) => id), sections.map(({ id }) => id)) || !same(sent, [...items.keys()])) return fail('conflict', { reason: 'changed', id: null });
    return saveMenu(ctx, venueId, order.flatMap(({ id, itemIds }) => {
      const section = sections.find((one) => one.id === id);
      return section ? [{ ...section, items: itemIds.flatMap((itemId) => items.get(itemId) ?? []) }] : [];
    }));
  },
  /** Reading a photo needs a service outside the phone. The demo has none and says so instead of inventing dishes. */
  'biz.menu.scan': () => notAllowed('off'),
  'biz.menu.import'(ctx, { venueId, draft }) {
    const check = new Check();
    const added: MenuSection[] = [];
    if (!Array.isArray(draft?.sections) || draft.sections.some((section) => !Array.isArray(section?.items))) check.add('draft', 'format');
    check.done();
    draft.sections.forEach((section, s) => {
      const name = check.l10n(`sections.${s}.name`, section.name, TEXT.menuSection, true);
      const items = section.items.map((item, i): MenuItem => {
        const field = `sections.${s}.items.${i}`;
        return {
          id: newId(ctx), name: check.l10n(`${field}.name`, item.name, TEXT.menuItem, true), note: check.l10n(`${field}.note`, item.note, TEXT.menuNote),
          priceGrosze: checkPrice(check, `${field}.priceGrosze`, item.priceGrosze), discount: null, allergens: null, diet: [], photo: null, available: true,
          alcohol: item.alcohol === true,
        };
      });
      added.push({ id: newId(ctx), name, items });
    });
    check.done();
    const sections = [...sectionsOf(ctx, venueId), ...added];
    if (itemCount(sections) > LIMITS.menuItems) return overLimit('menu_items', LIMITS.menuItems);
    return saveMenu(ctx, venueId, sections);
  },
});

