/** „Dopisz lokal do listy”: a real place that is not in TAPI yet, by hand or from a file. */
import type { DateKey, DietTag, L10n, LatLng, ListedInput, ListedPicture, Weekday } from '../../contract';
import { LINK_HOSTS, TEXT, TOWN, TRAITS, VENUE_KINDS } from '../../../config/business';
import { Check, fail, forUsers, localNow, notFound, uniq, type Handlers } from '../context';
import { townRef } from '../../towns/first';
import { distanceM } from '../rules/venues';
import { listedCard, listedMenu, logoOf, photoOf } from '../seed/listed';
import { addDays, isDate, isTime } from '../time';
import { checkTown } from '../towns';
import { adminVenueView } from './admin.venues';
import { auditVenue, checkLink } from './biz.shared';
import { checkPin, duplicateOf, newVenue, standing, standingAt } from './venues';

const DIETS: readonly DietTag[] = ['vegetarian', 'vegan', 'gluten_free', 'spicy'];
const MOST = { sources: 8, sections: 40, inSection: 100, items: 300, name: 80, kind: 40, seasons: 12, photos: 20, dishPhotos: 100, side: 8000 };
/** Only pictures that lie on our own page (`config/foto.ts`): the app never asks a stranger’s server. */
const FOTO = /^foto\/[a-z0-9-]+\/[a-z0-9-]+\.(avif|webp|jpg|png)$/;
const PICTURE_ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const DAYS = [1, 2, 3, 4, 5, 6, 7] as const;

/** Everything is checked again: the file comes from a person's computer. What it does not say stays `null`. */
function read(check: Check, raw: unknown, today: DateKey): ListedInput {
  const place = (isObject(raw) ? raw : {}) as Partial<ListedInput>;
  const words = (field: string, value: unknown, max: number): L10n | null => {
    if (value !== undefined && value !== null && !isObject(value)) check.add(field, 'format');
    const said = check.l10n(field, isObject(value) ? (value as unknown as L10n) : undefined, max);
    return said.pl ? said : null;
  };
  const list = <Item,>(field: string, value: readonly Item[] | null | undefined, most: number): readonly Item[] => {
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value)) return check.add(field, 'format'), [];
    return value.length > most ? (check.add(field, 'too_long'), []) : value;
  };
  const yes = (field: string, value: unknown): boolean => {
    if (value !== undefined && value !== null && typeof value !== 'boolean') check.add(field, 'format');
    return value === true;
  };
  const link = (field: string, value: unknown, hosts?: readonly string[]) => checkLink(check, field, value, hosts);

  const key = check.text('key', place.key, 60, { required: true });
  if (key && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(key)) check.add('key', 'format');
  check.oneOf('kind', place.kind, Object.keys(VENUE_KINDS));
  const sources = list('sources', place.sources, MOST.sources).map((one) => {
    const said = isObject(one) ? one : { name: '', url: '' };
    if (!said.url) check.add('sources', 'required');
    // Some of these pages have no https. We may say their address, only the app never opens it.
    const url = typeof said.url === 'string' ? said.url.trim() : said.url;
    link('sources', typeof url === 'string' ? url.replace(/^http:/, 'https:') : url);
    return { name: check.text('sources', said.name, MOST.name, { required: true }), url: String(url ?? '') };
  });
  // Without a source there is no „skąd to wiemy”.
  if (!sources.length) check.add('sources', 'required');
  if (!place.checkedOn) check.add('checkedOn', 'required');
  else if (!isDate(place.checkedOn)) check.add('checkedOn', 'format');
  else if (place.checkedOn > addDays(today, 1)) check.add('checkedOn', 'too_big');
  const months = place.months === undefined || place.months === null ? null : [...list('months', place.months, 12)];
  if (months?.some((month) => !Number.isInteger(month) || month < 1 || month > 12)) check.add('months', 'format');
  const traits = list('traits', place.traits, 50);
  if (traits.some((trait) => !(trait in TRAITS))) check.add('traits', 'unknown');
  if (place.week !== undefined && place.week !== null && !isObject(place.week)) check.add('week', 'format');
  const rangesOf = (field: string, said: unknown) => {
    const ranges = list(field, said as [string, string][] | null | undefined, 3);
    if (ranges.some((range) => !Array.isArray(range) || !isTime(range[0]) || !isTime(range[1]))) check.add(field, 'format');
    return [...ranges];
  };
  const week = isObject(place.week) ? Object.fromEntries(DAYS.map((day) => [day, rangesOf(`week.${day}`, (place.week as NonNullable<ListedInput['week']>)[day])])) as ListedInput['week'] : null;
  const seasons = list('seasons', place.seasons, MOST.seasons).map((one) => {
    const season = (isObject(one) ? one : {}) as Partial<NonNullable<ListedInput['seasons']>[number]>;
    // A leap year, so that a season may end on the 29th of February.
    const day = (value: unknown) => (typeof value === 'string' && /^\d\d-\d\d$/.test(value) && isDate(`2028-${value}`) ? value : (check.add('seasons', value === undefined || value === null ? 'required' : 'format'), ''));
    const said = season.week ?? null;
    if (said !== null && !isObject(said)) check.add('seasons', 'format');
    return {
      from: day(season.from), to: day(season.to),
      week: isObject(said) ? Object.fromEntries(DAYS.map((one) => [one, (said as Partial<Record<Weekday, unknown>>)[one] === null ? null : rangesOf('seasons', (said as Partial<Record<Weekday, unknown>>)[one])])) : null,
    };
  });
  const matching = (field: string, value: unknown, shape: RegExp) => (typeof value === 'string' && shape.test(value) ? value : (check.add(field, value === undefined || value === null ? 'required' : 'format'), ''));
  const sized = (field: string, one: Partial<ListedPicture>) => ({
    id: matching(field, one.id, PICTURE_ID), ref: matching(field, one.ref, FOTO), w: check.int(field, one.w, 1, MOST.side), h: check.int(field, one.h, 1, MOST.side), color: matching(field, one.color, /^#[0-9a-f]{6}$/),
  });
  const pictures = (field: 'photos' | 'dishPhotos', most: number): ListedPicture[] => list(field, place[field], most).map((raw) => {
    const one = (isObject(raw) ? raw : {}) as Partial<ListedPicture>;
    const kind = one.kind ?? 'mood';
    if (!['mood', 'place', 'render'].includes(kind)) check.add(field, 'unknown');
    const picture = {
      ...sized(field, one), focal: isObject(one.focal) ? one.focal : null, kind, label: words(field, one.label, TEXT.menuNote), about: words(field, one.about, TEXT.menuNote),
      author: check.optional(field, one.author, MOST.name), license: check.optional(field, one.license, MOST.kind), url: link(field, one.url),
    };
    if (picture.focal && ![picture.focal.x, picture.focal.y].every((part) => typeof part === 'number' && part >= 0 && part <= 1)) check.add(field, 'format');
    // Whose it is and where it comes from stands under every photograph that the venue has not drawn itself. A free licence asks for its name too.
    if (kind === 'render' ? !picture.label : !picture.author || !picture.url || (kind === 'place' && (!picture.license || !(picture.label ?? picture.about)))) check.add(field, 'required');
    return picture;
  });
  const photos = pictures('photos', MOST.photos);
  const dishPhotos = pictures('dishPhotos', MOST.dishPhotos);
  if (new Set([...photos, ...dishPhotos].map(({ id }) => id)).size < photos.length + dishPhotos.length) check.add('photos', 'format');
  const sign = place.logo === undefined || place.logo === null ? null : sized('logo', isObject(place.logo) ? place.logo : {});
  if (sign && sign.w !== sign.h) check.add('logo', 'format');
  let total = 0;
  const menu = list('menu', place.menu, MOST.sections).map((section) => ({
    section: check.l10n('menu', section?.section, TEXT.menuSection, true),
    items: list('menu', section?.items, MOST.inSection).map((item) => {
      total++;
      const price = item?.price ?? null;
      if (price !== null && (typeof price !== 'number' || !Number.isFinite(price) || price < 0 || price > 100_000)) check.add('menu', 'format');
      const diet = list('menu', item?.diet, 10);
      if (diet.some((one) => !DIETS.includes(one))) check.add('menu', 'unknown');
      const photo = item?.photo ?? null;
      if (photo !== null && ![...photos, ...dishPhotos].some(({ id }) => id === photo)) check.add('menu', 'unknown');
      return { name: check.l10n('menu', item?.name, TEXT.menuItem, true), price, note: words('menu', item?.note, TEXT.menuNote), diet: uniq(diet), alcohol: yes('menu', item?.alcohol), photo };
    }),
  }));
  if (total > MOST.items) check.add('menu', 'too_long');
  const booking = isObject(place.booking) ? place.booking : null;
  if (place.hue !== undefined && place.hue !== null) check.int('hue', place.hue, 0, 359);
  return {
    key, name: check.text('name', place.name, TEXT.venueName, { required: true }), fullName: check.optional('fullName', place.fullName, TEXT.about), kind: place.kind ?? 'other',
    kindName: words('kindName', place.kindName, MOST.kind), address: check.text('address', place.address, TEXT.address, { required: true }),
    district: check.optional('district', place.district, TEXT.personName), lat: place.lat ?? NaN, lng: place.lng ?? NaN, town: place.town ?? null, approx: yes('approx', place.approx),
    phone: check.phone('phone', place.phone), phone2: check.phone('phone2', place.phone2), website: link('website', place.website),
    instagram: link('instagram', place.instagram, LINK_HOSTS.instagram), facebook: link('facebook', place.facebook, LINK_HOSTS.facebook),
    week, hoursNote: words('hoursNote', place.hoursNote, TEXT.menuNote), season: words('season', place.season, TEXT.menuNote), months, seasons, photos, dishPhotos, logo: sign, menu,
    menuNote: words('menuNote', place.menuNote, TEXT.menuNote), menuWhole: yes('menuWhole', place.menuWhole), traits: uniq(traits),
    booking: booking && { url: link('booking.url', booking.url), note: words('booking.note', booking.note, TEXT.menuNote) },
    tagline: check.l10n('tagline', place.tagline, TEXT.tagline), about: check.l10n('about', place.about, TEXT.about), hue: place.hue ?? null, alcohol: yes('alcohol', place.alcohol),
    checkedOn: place.checkedOn ?? today, sources,
  };
}

export const adminListed: Handlers = forUsers({
  'admin.venues.saveListed'(ctx, args) {
    const check = new Check();
    const place = read(check, args.place, localNow(ctx).date);
    const near = checkPin(check, (isObject(args.place) ? args.place : {}) as unknown as LatLng);
    const said = checkTown(check, place.town);
    if (said && near && distanceM(said, place) > TOWN.reachKm * 1000) check.add('town', 'unknown');
    const town = said ? townRef(said) : near;
    check.done();
    const known = ctx.db.all('venues').find((venue) => venue.slug === place.key || venue.id === place.key);
    // It has a team already, or was never on the list: a file never writes over such a place.
    if (known && (!known.listing || known.removedAt !== null || ctx.db.by('members', 'venueId', known.id).some(({ access }) => access === 'active'))) return fail('conflict', { reason: 'duplicate_venue', id: known.id });
    const twin = known || args.notDuplicate ? undefined : duplicateOf(ctx, place.name, place);
    if (twin) return fail('conflict', { reason: 'duplicate_venue', id: twin.id });
    const card = listedCard(place, town?.country ?? 'PL');
    const venue = known ?? newVenue(ctx, { name: place.name, kind: place.kind, address: place.address, lat: place.lat, lng: place.lng, phone: card.phone, week: card.week, status: 'verified', town });
    ctx.db.patch('venues', venue.id, {
      ...card, ...(town ? standing(town) : standingAt(place)), slug: place.key, booking: { ...venue.booking, enabled: false },
      // A file without pictures takes none away.
      ...(place.photos?.length && { photos: place.photos.map((photo) => photoOf(photo, card.hue)) }), ...(place.logo && { logo: logoOf(place.logo) }),
    });
    // Nobody stands behind it yet, so there is no code to tap either.
    if (!known) for (const { id } of ctx.db.by('stands', 'venueId', venue.id)) ctx.db.remove('stands', id);
    ctx.db.put('menus', { id: venue.id, sections: listedMenu(place) });
    auditVenue(ctx, 'admin.venues.saveListed', venue);
    return adminVenueView(ctx, venue.id);
  },
  'admin.venues.checked'(ctx, { venueId }) {
    const venue = ctx.db.get('venues', venueId);
    if (!venue?.listing || venue.removedAt !== null) return notFound();
    ctx.db.patch('venues', venue.id, { listing: { ...venue.listing, checkedOn: localNow(ctx).date } });
    auditVenue(ctx, 'admin.venues.checked', venue);
    return adminVenueView(ctx, venue.id);
  },
});
