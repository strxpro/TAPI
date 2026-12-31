/**
 * The part of src/view/api/contract.ts and src/view/config/business.ts the functions need.
 *
 * A copy, because a deployed function sees only the files of this folder. `_tests/contract.test.ts`
 * compares it with the originals: a change there that is missing here fails the tests.
 */

export type Locale = 'pl' | 'en' | 'it';
export interface L10n {
  pl: string;
  en: string;
  it: string;
}

type InvalidReason = 'required' | 'too_short' | 'too_long' | 'too_small' | 'too_big' | 'format' | 'unknown';

/** What the functions raise themselves. Failures of the database are passed on as they came. */
export interface OwnFailures {
  not_signed_in: Record<string, never>;
  not_allowed: { reason: 'off' };
  invalid: { fields: Record<string, InvalidReason> };
  server: { ref: string | null };
}

export const ERROR_CODES = [
  'not_signed_in',
  'not_allowed',
  'not_found',
  'invalid',
  'limit',
  'too_soon',
  'expired',
  'already_used',
  'no_points',
  'alcohol',
  'closed',
  'full',
  'conflict',
  'offline',
  'server',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export interface MenuDraft {
  sections: { name: L10n; items: { name: L10n; note: L10n; priceGrosze: number | null; alcohol: boolean }[] }[];
}

export interface PlanPlaceRef {
  type: 'venue' | 'spot' | 'event';
  id: string;
  stayMin?: number;
  /** Missing = 0. */
  day?: number;
}
/** The fields of a `PlanDraft` that become sentences. */
export interface PlanFacts {
  stops: {
    place: PlanPlaceRef & { name: L10n; note: L10n };
    arrive: string;
    leave: string;
    fromPreviousM: number | null;
    why: ('mood' | 'interest' | 'near' | 'budget' | 'offer' | 'event')[];
    warning: null | 'closed' | 'late';
  }[];
  walkM: number;
}

export type NotificationTopic =
  | 'bookings'
  | 'points'
  | 'social'
  | 'follows'
  | 'discover'
  | 'biz.bookings'
  | 'biz.reviews'
  | 'biz.weeklyReport'
  | 'biz.taps'
  | 'biz.orders'
  | 'news'
  | 'offers'
  | 'always';

/** LIMITS, TEXT, PLANNER and CITY of business.ts. */
export const PHOTO_BYTES = 6_000_000;
export const MENU_ITEMS = 300;
export const MENU_SCAN = { pages: 10, pdfBytes: 10_000_000, pdfPages: 10 } as const;
export const TEXT = { menuSection: 40, menuItem: 80, menuNote: 200, planName: 60 } as const;
/** In one day. */
export const PLAN_STOPS = 8;
export const TIME_ZONE = 'Europe/Warsaw';

/** `pickText` of the contract. */
export const pickText = (text: L10n, locale: Locale): string => text[locale].trim() || text.pl;
