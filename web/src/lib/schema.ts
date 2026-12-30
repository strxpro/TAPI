import 'server-only';
import { pickText, type EventDetail, type HoursRange, type Locale, type MenuItem, type MenuSection, type VenueDetail, type VenueKind, type Weekday } from '@tapi/api/contract';
import { siteUrl } from './env';
import { hasHours, hasText, isAllDay, WEEKDAYS } from './format';
import { localePath } from './i18n';
import { absolutePhoto } from './media';

/* What search engines read. The same facts as on the page, nothing more. */

const TYPE: Record<VenueKind, string> = {
  cafe: 'CafeOrCoffeeShop', sweets: 'Bakery', restaurant: 'Restaurant', bar: 'BarOrPub', club: 'NightClub',
  culture: 'EntertainmentBusiness', shop: 'Store', beauty: 'BeautySalon', stay: 'LodgingBusiness', other: 'LocalBusiness',
};
const FOOD: ReadonlySet<VenueKind> = new Set(['cafe', 'sweets', 'restaurant', 'bar']);
const DAY: Record<Weekday, string> = { 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday', 6: 'Saturday', 7: 'Sunday' };
const DIET: Partial<Record<MenuItem['diet'][number], string>> = {
  vegetarian: 'https://schema.org/VegetarianDiet', vegan: 'https://schema.org/VeganDiet', gluten_free: 'https://schema.org/GlutenFreeDiet',
};

const time = (range: HoursRange) => (isAllDay(range) ? { opens: '00:00', closes: '23:59' } : { opens: range.open, closes: range.close });
const price = (grosze: number): string => (grosze / 100).toFixed(2);
/** Street and number. The city is a field of its own, owners often type it as well. */
const address = (text: string) => ({
  '@type': 'PostalAddress',
  streetAddress: text.replace(/,?\s*(\d{2}-\d{3}\s*)?Kraków\s*$/i, '') || text,
  addressLocality: 'Kraków',
  addressCountry: 'PL',
});

export function venueSchema(venue: VenueDetail, menu: MenuSection[], locale: Locale): object {
  const url = `${siteUrl}${localePath(locale, `/v/${venue.slug}`)}`;
  const images = venue.photos.map(absolutePhoto).filter((src) => src !== null);
  const text = hasText(venue.about) ? venue.about : venue.tagline;
  const social = [venue.links.website, venue.links.instagram, venue.links.facebook].filter((link) => link !== null);
  const sections = menu.filter((section) => section.items.length > 0);
  return {
    '@context': 'https://schema.org',
    '@type': TYPE[venue.kind],
    '@id': `${siteUrl}/v/${venue.slug}#lokal`,
    name: venue.name,
    url,
    ...(hasText(text) ? { description: pickText(text, locale) } : {}),
    ...(images.length ? { image: images } : {}),
    ...(venue.phone ? { telephone: venue.phone } : {}),
    ...(venue.priceLevel ? { priceRange: '$'.repeat(venue.priceLevel) } : {}),
    address: address(venue.address),
    geo: { '@type': 'GeoCoordinates', latitude: venue.lat, longitude: venue.lng },
    ...(social.length ? { sameAs: social } : {}),
    ...(hasHours(venue)
      ? {
          openingHoursSpecification: WEEKDAYS.flatMap((weekday) =>
            venue.week[weekday].map((range) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: `https://schema.org/${DAY[weekday]}`, ...time(range) })),
          ),
        }
      : {}),
    ...(venue.exceptions.length
      ? {
          specialOpeningHoursSpecification: venue.exceptions.flatMap(({ date, ranges }) =>
            (ranges.length ? ranges.map(time) : [{ opens: '00:00', closes: '00:00' }]).map((hours) => ({
              '@type': 'OpeningHoursSpecification', validFrom: date, validThrough: date, ...hours,
            })),
          ),
        }
      : {}),
    ...(venue.rating
      ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: venue.rating.average, reviewCount: venue.rating.count, bestRating: 5, worstRating: 1 } }
      : {}),
    ...(FOOD.has(venue.kind) ? { acceptsReservations: venue.takesBookings } : {}),
    ...(FOOD.has(venue.kind) && sections.length
      ? {
          hasMenu: {
            '@type': 'Menu',
            url: `${url}#menu`,
            inLanguage: locale,
            hasMenuSection: sections.map((section) => ({
              '@type': 'MenuSection',
              name: pickText(section.name, locale),
              hasMenuItem: section.items.map((item) => {
                const diets = item.diet.map((diet) => DIET[diet]).filter(Boolean);
                return {
                  '@type': 'MenuItem',
                  name: pickText(item.name, locale),
                  ...(hasText(item.note) ? { description: pickText(item.note, locale) } : {}),
                  ...(item.priceGrosze === null ? {} : { offers: { '@type': 'Offer', price: price(item.priceGrosze), priceCurrency: 'PLN' } }),
                  ...(diets.length ? { suitableForDiet: diets } : {}),
                };
              }),
            })),
          },
        }
      : {}),
  };
}

export function eventSchema(event: EventDetail, locale: Locale): object {
  const image = event.cover ? absolutePhoto(event.cover) : null;
  const url = `${siteUrl}${localePath(locale, `/w/${encodeURIComponent(event.id)}`)}`;
  return {
    '@context': 'https://schema.org',
    '@type': event.kind === 'music' ? 'MusicEvent' : event.kind === 'food' ? 'FoodEvent' : 'Event',
    name: pickText(event.title, locale),
    url,
    startDate: event.startsAt,
    ...(event.endsAt ? { endDate: event.endsAt } : {}),
    eventStatus: `https://schema.org/${event.cancelled ? 'EventCancelled' : 'EventScheduled'}`,
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    ...(hasText(event.about) ? { description: pickText(event.about, locale) } : {}),
    ...(image ? { image: [image] } : {}),
    location: {
      '@type': 'Place', name: event.place.name, address: address(event.place.address),
      geo: { '@type': 'GeoCoordinates', latitude: event.place.lat, longitude: event.place.lng },
    },
    ...(event.priceGrosze === 0 ? { isAccessibleForFree: true } : {}),
    ...(event.priceGrosze === null ? {} : { offers: { '@type': 'Offer', price: price(event.priceGrosze), priceCurrency: 'PLN', url: event.ticketUrl ?? url } }),
  };
}
