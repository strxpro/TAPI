/**
 * Real places from our list (`src/view/assets/lokale`, made by tools/lokale.py). Nobody of them is in TAPI yet, so they have no stand,
 * offers, stories, events, guests and opinions here either: only what the place says about itself in public, and where we read it.
 */
import type { DietTag, L10n, Mood, Photo, PhotoCut, PhotoSource, TownRef, VenueKind, VenueTrait, WeekHours, Weekday } from '../../contract';
import { BOOKING, COUNTRIES, PLANNER } from '../../../config/business';
import { FIRST_TOWN } from '../../towns/first';
import { addDays, instant, iso } from '../time';
import { venueId } from './city';
import type { Part } from './index';

interface ListedPhoto {
  id: string;
  w: number;
  h: number;
  color: string;
  focal: { x: number; y: number };
  kind: PhotoSource['kind'];
  label: L10n;
  about: L10n;
  author: string | null;
  url: string | null;
  cut?: { ref: string; w: number; h: number; at?: PhotoCut['at']; pose?: PhotoCut['pose'] };
}
/** One place as it stands in the files, and as the panel takes it from a file. Prices in złoty or euro. */
export interface ListedPlace {
  key: string;
  name: string;
  fullName: string | null;
  kind: VenueKind;
  kindName: L10n | null;
  address: string;
  district: string | null;
  lat: number;
  lng: number;
  approx: boolean;
  phone: string | null;
  phone2: string | null;
  website: string | null;
  instagram: string | null;
  facebook: string | null;
  /** `null` = the place does not say, `[]` = closed that day. */
  week: Partial<Record<Weekday, [open: string, close: string][]>> | null;
  hoursNote: L10n | null;
  season: L10n | null;
  /** The months it is open, 1–12. `null` = the place does not say. */
  months: number[] | null;
  menu: { section: L10n; items: { name: L10n; price: number | null; note: L10n | null; diet?: DietTag[]; alcohol?: boolean }[] }[];
  menuNote: L10n | null;
  traits: VenueTrait[];
  booking: { url: string | null; note: L10n | null } | null;
  tagline: L10n;
  about: L10n;
  hue: number | null;
  alcohol: boolean;
  checkedOn: string;
  sources: { name: string; url: string }[];
  photos: ListedPhoto[];
  logo: { id: string; w: number; h: number; color: string } | null;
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
function levelOf({ kind, menu }: ListedPlace, spend: Record<1 | 2 | 3, number>): 1 | 2 | 3 | null {
  const prices = kind === 'culture' || kind === 'shop' ? [] : menu.flatMap(({ items }) => items.flatMap(({ price }) => price ?? [])).sort((a, b) => a - b);
  if (prices.length < ENOUGH) return null;
  const usual = prices[prices.length >> 1]! * 100;
  return ([1, 2] as const).find((level) => usual <= (spend[level] + spend[(level + 1) as 2 | 3]) / 2) ?? 3;
}

function photoOf({ id, w, h, color, focal, kind, label, about, author, url, cut }: ListedPhoto, hue: number | null): Photo {
  return {
    id: `photo-${id}`, ref: PREFIX + id, width: w, height: h, color, focal, hue, about, source: { kind, label, author, url },
    cut: cut ? { ref: cut.ref.includes('/') ? cut.ref : PREFIX + cut.ref, width: cut.w, height: cut.h, ...(cut.at && { at: cut.at }), ...(cut.pose && { pose: cut.pose }) } : null,
  };
}

export const listedSeed = (town: TownRef, places: readonly ListedPlace[], pictures: Record<string, unknown>): Part => ({ today }) => {
  for (const [name, file] of Object.entries(pictures)) files.set(name, file);
  const { timezone, currency } = COUNTRIES[town.country];
  // Older than any „Nowe”: the place is not new, only our list is.
  const since = iso(instant(addDays(today, -120), '10:00', timezone));
  return {
    venues: places.map((v) => ({
      id: venueId(v.key), demo: true, slug: v.key, name: v.name, kind: v.kind, tagline: v.tagline, about: v.about, address: v.address, district: v.district,
      ...(town.id !== FIRST_TOWN.id && { town }), lat: v.lat, lng: v.lng, timezone, phone: v.phone, email: null, emailPublic: false,
      links: { website: v.website, instagram: v.instagram, facebook: v.facebook, googleReview: null },
      priceLevel: levelOf(v, PLANNER.spendIn[currency]), moods: MOODS[v.kind] ?? [], traits: v.traits, updatedAt: null, photos: v.photos.map((photo) => photoOf(photo, v.hue)),
      logo: v.logo && { id: v.logo.id, ref: PREFIX + v.logo.id, width: v.logo.w, height: v.logo.h, color: v.logo.color, focal: { x: 0.5, y: 0.5 } }, hue: v.hue,
      week: Object.fromEntries(DAYS.map((day) => [day, (v.week?.[day] ?? []).map(([open, close]) => ({ open, close }))])) as WeekHours,
      exceptions: [], closedOn: null, hidden: false, status: 'verified' as const, inReview: false, statement: null, application: null, pendingChange: null,
      booking: { ...BOOKING.settings, enabled: false }, plan: 'base' as const, planBy: null, planUntil: null, monthGrosze: 0, trialUsedAt: null, remindedOf: null,
      founderUntil: null, createdAt: since, publicSince: since, removedAt: null, alcohol: v.alcohol, kindName: v.kindName,
      listing: {
        checkedOn: v.checkedOn, sources: v.sources, fullName: v.fullName, hoursNote: v.hoursNote, seasonNote: v.season, menuNote: v.menuNote,
        booking: v.booking?.url || v.booking?.note ? v.booking : null, phone2: v.phone2, approx: v.approx, months: v.months,
      },
    })),
    menus: places.map((v) => ({
      id: venueId(v.key), demo: true,
      sections: v.menu.map((section, s) => ({
        id: `m-${v.key}-${s}`, name: section.section,
        items: section.items.map((item, i) => ({
          id: `m-${v.key}-${s}-${i}`, name: item.name, note: item.note ?? NOTHING, priceGrosze: item.price === null ? null : Math.round(item.price * 100),
          discount: null, allergens: null, diet: item.diet ?? [], photo: null, available: true, alcohol: item.alcohol === true,
        })),
      })),
    })),
  };
};
