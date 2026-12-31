import type { VenueRole } from '../../api/contract';
import type { RouteName } from '../../shell/routes';

const TODAY = { tab: 'biz.today', title: 'tourToday', text: 'tourTodayText' } as const;
const BOOKINGS = { tab: 'biz.bookings', title: 'tourBookings', text: 'tourBookingsText' } as const;
const REDEEM = { tab: 'biz.redeem', title: 'tourRedeem', text: 'tourRedeemText' } as const;
const OFFERS = { tab: 'biz.offers', title: 'tourOffers', text: 'tourOffersText' } as const;
const VENUE = { tab: 'biz.venue', title: 'tourVenue', text: 'tourVenueText' } as const;

/** In the order of the bottom bar. What the staff cannot change it does not hear about. */
export const stepsFor = (role: VenueRole, bookings: boolean) =>
  [TODAY, ...(bookings ? [BOOKINGS] : []), REDEEM, ...(role === 'owner' ? [OFFERS, VENUE] : [{ ...VENUE, text: 'tourStaffText' } as const])];

export const helpKeys = {
  'biz.today': 'todayHelp', 'biz.bookings': 'bookingsHelp', 'biz.booking-settings': 'bookingsHelp', 'biz.redeem': 'redeemHelp', 'biz.offers': 'offersHelp', 'biz.offer-edit': 'offersHelp',
  'biz.venue': 'venueHelp', 'biz.card': 'cardHelp', 'biz.photos': 'photosHelp', 'biz.menu': 'menuHelp', 'biz.hours': 'hoursHelp', 'biz.reviews': 'reviewsHelp',
  'biz.team': 'teamHelp', 'biz.stands': 'standsHelp', 'biz.results': 'resultsHelp', 'biz.plan': 'planHelp', 'biz.settings': 'settingsHelp', 'biz.story-new': 'storyHelp',
  'biz.event-edit': 'eventHelp', 'biz.start': 'startHelp', 'biz.recommend': 'recommendHelp',
} as const satisfies Partial<Record<RouteName, string>>;
