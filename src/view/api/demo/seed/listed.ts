/**
 * Real places from our list (`src/view/assets/lokale`, made by tools/lokale.py). Nobody of them is in TAPI yet, so they have no stand,
 * offers, stories, events, guests and opinions here either: only what the place says about itself in public, and where we read it.
 */
import type { CountryCode, DateKey, L10n, ListedInput, ListedPicture, Mood, Photo, PhotoCut, PhotoSource, TownRef, VenueKind, WeekHours, Weekday } from '../../contract';
import { BOOKING, COUNTRIES, PLANNER } from '../../../config/business';
import { FIRST_TOWN } from '../../towns/first';
import type { Season } from '../rules/hours';
import { addDays, instant, iso } from '../time';
import { spotRows, venueId } from './city';
import type { Part } from './index';
import type { CitySpot } from './spots';

/** As in a file for the panel, only told in full, and with what the tool has cut out of it. */
interface ListedPhoto extends Required<ListedPicture> {
  /** A file of the town, inside the app: it is there without the net. */
  inside?: true;
  cut?: { ref: string; w: number; h: number; at?: PhotoCut['at']; pose?: PhotoCut['pose'] };
}
/** As the panel takes it from a file, with every field said, and the pictures that came with the app. */
export interface ListedPlace extends Omit<Required<ListedInput>, 'menuWhole' | 'seasons' | 'photos' | 'dishPhotos' | 'menu'>, Pick<ListedInput, 'menuWhole' | 'seasons'> {
  menu: NonNullable<ListedInput['menu']>;
  photos: ListedPhoto[];
  /** Only of dishes: the gallery takes them from the menu. */
  dishPhotos: ListedPhoto[];
  /** Days when it is open differently, or not at all. */
  days?: { date: DateKey; hours: [open: string, close: string][]; note: L10n | null }[];
}

const PREFIX = 'listed/';
const files = new Map<string, unknown>();
/** The website reads this seed as well, and there a picture import is an object, not an address. */
export function listedUrl(ref: string): string | null {
  const file = ref.startsWith(PREFIX) ? files.get(ref.slice(PREFIX.length)) : null;
  return typeof file === 'string' ? file : null;
}

const NOTHING: L10n = { pl: '', en: '', it: '' };
const DAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7];
/** What people come for. Our own word, good for the filter and the plan of a day. */
const MOODS: Partial<Record<VenueKind, Mood[]>> = {
  restaurant: ['foodie'], sweets: ['foodie', 'calm'], cafe: ['calm'], bar: ['party'], club: ['party'], culture: ['culture'],
};

/** Taken from the prices in its menu, so that a plan and a filter know what to expect. Fewer prices than this say nothing. */
const ENOUGH = 5;
function levelOf({ kind, menu = [] }: ListedInput, spend: Record<1 | 2 | 3, number>): 1 | 2 | 3 | null {
  const prices = kind === 'culture' || kind === 'shop' ? [] : menu.flatMap(({ items }) => items.flatMap(({ price }) => price ?? [])).sort((a, b) => a - b);
  if (prices.length < ENOUGH) return null;
  const usual = prices[prices.length >> 1]! * 100;
  return ([1, 2] as const).find((level) => usual <= (spend[level] + spend[(level + 1) as 2 | 3]) / 2) ?? 3;
}

/** Of a place that is not this one we say so, whatever the file says. */
const MOOD: L10n = { pl: 'zdjęcie poglądowe', en: 'illustrative photo', it: 'foto indicativa' };
const CENTRE = { x: 0.5, y: 0.5 };
/** With a cut-out thing only for the pictures that came with the app. */
type Picture = ListedPicture & Partial<Pick<ListedPhoto, 'inside' | 'cut'>>;
export function photoOf({ id, ref, inside, w, h, color, focal, kind = 'mood', label, about, author, license, url, cut }: Picture, hue: number | null): Photo {
  const source: PhotoSource = { kind, label: kind === 'mood' ? MOOD : (label ?? about ?? MOOD), author: author ?? null, ...(license && { license }), url: url ?? null };
  return {
    id: `photo-${id}`, ref: inside ? PREFIX + id : ref, width: w, height: h, color, focal: focal ?? CENTRE, hue, about: about ?? null, source,
    cut: cut ? { ref: cut.ref.includes('/') ? cut.ref : PREFIX + cut.ref, width: cut.w, height: cut.h, ...(cut.at && { at: cut.at }), ...(cut.pose && { pose: cut.pose }) } : null,
  };
}
export const logoOf = ({ id, ref, inside, w, h, color }: NonNullable<ListedInput['logo']> & { inside?: boolean }): Photo => ({
  id, ref: inside ? PREFIX + id : ref, width: w, height: h, color, focal: CENTRE,
});

const weekOf = (week: ListedInput['week']): WeekHours =>
  Object.fromEntries(DAYS.map((day) => [day, (week?.[day] ?? []).map(([open, close]) => ({ open, close }))])) as WeekHours;
const seasonOf = ({ from, to, week }: NonNullable<ListedInput['seasons']>[number]): Season => ({
  from, to, week: week && Object.fromEntries(DAYS.map((day) => [day, week[day] === null ? null : (week[day] ?? []).map(([open, close]) => ({ open, close }))])),
});

/** The card and the menu as the engine keeps them. The panel (`admin.venues.saveListed`) reads a file with the same two. */
export const listedCard = (v: ListedInput, country: CountryCode) => ({
  name: v.name, kind: v.kind, tagline: v.tagline ?? NOTHING, about: v.about ?? NOTHING, address: v.address, district: v.district ?? null, lat: v.lat, lng: v.lng,
  phone: v.phone ?? null, links: { website: v.website ?? null, instagram: v.instagram ?? null, facebook: v.facebook ?? null, googleReview: null },
  priceLevel: levelOf(v, PLANNER.spendIn[COUNTRIES[country].currency]), moods: MOODS[v.kind] ?? [], traits: v.traits ?? [], hue: v.hue ?? null,
  week: weekOf(v.week),
  alcohol: v.alcohol === true, kindName: v.kindName ?? null,
  listing: {
    checkedOn: v.checkedOn, sources: v.sources, fullName: v.fullName ?? null, hoursNote: v.hoursNote ?? null, seasonNote: v.season ?? null, menuNote: v.menuNote ?? null, ...(v.menuWhole && { menuWhole: true }),
    booking: v.booking?.url || v.booking?.note ? v.booking : null, phone2: v.phone2 ?? null, approx: v.approx === true, months: v.months ?? null, ...(v.seasons?.length && { seasons: v.seasons.map(seasonOf) }),
  },
});
function pictureOf({ photos, dishPhotos, hue }: Pick<ListedInput, 'hue' | 'photos' | 'dishPhotos'>, id: string | null | undefined): Photo | null {
  const found = id ? [...(photos ?? []), ...(dishPhotos ?? [])].find((one) => one.id === id) : undefined;
  return found ? photoOf(found, hue ?? null) : null;
}
export const listedMenu = (v: Pick<ListedInput, 'key' | 'hue' | 'menu' | 'photos' | 'dishPhotos'>) => (v.menu ?? []).map((section, s) => ({
  id: `m-${v.key}-${s}`, name: section.section,
  items: section.items.map((item, i) => ({
    id: `m-${v.key}-${s}-${i}`, name: item.name, note: item.note ?? NOTHING, priceGrosze: item.price === null ? null : Math.round(item.price * 100),
    discount: null, allergens: null, diet: item.diet ?? [], photo: pictureOf(v, item.photo), available: true, alcohol: item.alcohol === true,
  })),
}));

export const listedSeed = (town: TownRef, places: readonly ListedPlace[], pictures: Record<string, unknown>, spots: readonly CitySpot[] = []): Part => ({ today }) => {
  for (const [name, file] of Object.entries(pictures)) files.set(name, file);
  const { timezone } = COUNTRIES[town.country];
  // Older than any „Nowe”: the place is not new, only our list is.
  const since = iso(instant(addDays(today, -120), '10:00', timezone));
  return {
    venues: places.map((v) => ({
      ...listedCard(v, town.country), id: venueId(v.key), demo: true, slug: v.key, ...(town.id !== FIRST_TOWN.id && { town }), timezone, email: null, emailPublic: false, updatedAt: null,
      photos: v.photos.map((photo) => photoOf(photo, v.hue)),
      logo: v.logo && logoOf(v.logo),
      exceptions: (v.days ?? []).map(({ date, hours, note }) => ({ date, note, ranges: hours.map(([open, close]) => ({ open, close })) })), closedOn: null, hidden: false, status: 'verified' as const, inReview: false, statement: null, application: null, pendingChange: null,
      booking: { ...BOOKING.settings, enabled: false }, plan: 'base' as const, planBy: null, planUntil: null, monthGrosze: 0, trialUsedAt: null, remindedOf: null,
      founderUntil: null, createdAt: since, publicSince: since, removedAt: null,
    })),
    menus: places.map((v) => ({ id: venueId(v.key), demo: true, sections: listedMenu(v) })),
    ...(spots.length && { spots: spotRows(spots) }),
  };
};
