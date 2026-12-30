import 'server-only';
import {
  ApiError, cleanCode,
  type EventDetail, type HoursRange, type L10n, type MenuItem, type MenuSection, type Offer, type OpenState,
  type Photo, type ResultOf, type VenueCard, type VenueDetail, type VenueKind, type VenueRef, type WeekHours, type Weekday,
} from '@tapi/api/contract';
import { BOOKING, CITY, POINTS } from '@tapi/config/business';
import type { SiteData, SiteRead } from './types';

/*
 * A handful of invented places, so the site can be looked at without a database. Every page that shows
 * them says so and stays out of search engines. The names are made up on purpose.
 */

const l = (pl: string, en: string, it: string): L10n => ({ pl, en, it });
const none = l('', '', '');
const photo = (name: string, color: string, x = 0.5, y = 0.55): Photo => ({
  id: `foto-${name}`, ref: `asset/photos/${name}.webp`, width: 864, height: 1080, color, focal: { x, y },
});
const everyDay = (open: string, close: string): WeekHours => {
  const range: HoursRange[] = [{ open, close }];
  return { 1: range, 2: range, 3: range, 4: range, 5: range, 6: range, 7: range };
};
const DAY = 86_400_000;
const zone = CITY.timezone;

/** The UTC moment of a wall-clock time `days` from now. */
function moment(days: number, time: string, now = Date.now()): string {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(new Date(now + days * DAY));
  const guess = Date.parse(`${date}T${time}:00Z`);
  const shown = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short', timeStyle: 'medium' }).format(new Date(guess));
  return new Date(guess - (Date.parse(`${shown.replace(' ', 'T')}Z`) - guess)).toISOString();
}
const weekdayIn = (days: number, now: number): Weekday =>
  ((new Date(moment(days, '12:00', now)).getUTCDay() + 6) % 7 + 1) as Weekday;

function openState(week: WeekHours, now = Date.now()): OpenState {
  for (let ahead = -1; ahead <= 7; ahead++) {
    for (const range of week[weekdayIn(ahead, now)]) {
      const from = Date.parse(moment(ahead, range.open, now));
      const to = Date.parse(moment(range.close <= range.open ? ahead + 1 : ahead, range.close, now));
      if (from <= now && now < to) return { open: true, closesAt: new Date(to).toISOString(), opensAt: null, why: 'hours' };
      if (from > now) return { open: false, closesAt: null, opensAt: new Date(from).toISOString(), why: 'hours' };
    }
  }
  return { open: false, closesAt: null, opensAt: null, why: 'hours' };
}

interface Sample {
  slug: string;
  stand: string;
  name: string;
  kind: VenueKind;
  tagline: L10n;
  about: L10n;
  address: string;
  district: string;
  lat: number;
  lng: number;
  priceLevel: 1 | 2 | 3;
  week: WeekHours;
  photos: Photo[];
  bookings: boolean;
  offer: { title: L10n; terms: L10n; cost: number; photo: Photo | null } | null;
  menu: { name: L10n; items: Pick<MenuItem, 'name' | 'note' | 'priceGrosze' | 'allergens' | 'diet'>[] }[];
}

const SAMPLES: Sample[] = [
  {
    slug: 'kawiarnia-przyklad', stand: 'TEST22AA', name: 'Kawiarnia Przykład', kind: 'cafe',
    tagline: l('Jasna sala i ziarna palone co tydzień', 'A bright room and beans roasted weekly', 'Una sala luminosa e caffè tostato ogni settimana'),
    about: l(
      'Lokal wymyślony na potrzeby pokazu. Tak wygląda strona kawiarni, która dołączyła do TAPI.',
      'A place invented for this preview. This is what a café on TAPI looks like.',
      'Un locale inventato per questa anteprima. Così appare un bar presente su TAPI.',
    ),
    address: 'ul. Przykładowa 1, Kraków', district: 'Kazimierz', lat: 50.0512, lng: 19.9463, priceLevel: 2,
    week: { ...everyDay('08:00', '20:00'), 7: [{ open: '09:00', close: '18:00' }] },
    photos: [photo('kawiarnia-1', '#3a2f28', 0.45), photo('kawiarnia-2', '#2b2420', 0.5, 0.6)],
    bookings: false,
    offer: {
      title: l('Kawa przelewowa za punkty', 'A filter coffee for points', 'Un caffè filtro con i punti'),
      terms: l('Jedna na osobę. Na miejscu albo na wynos.', 'One per person. Here or to go.', 'Uno a persona. Al tavolo o da asporto.'),
      cost: 300, photo: null,
    },
    menu: [
      {
        name: l('Kawa', 'Coffee', 'Caffè'),
        items: [
          { name: l('Espresso', 'Espresso', 'Espresso'), note: none, priceGrosze: 1_000, allergens: [], diet: ['vegan'] },
          { name: l('Kawa przelewowa', 'Filter coffee', 'Caffè filtro'), note: l('Ziarna zmieniają się co tydzień', 'The beans change every week', 'I chicchi cambiano ogni settimana'), priceGrosze: 1_650, allergens: null, diet: ['vegan'] },
          { name: l('Cappuccino', 'Cappuccino', 'Cappuccino'), note: none, priceGrosze: 1_500, allergens: ['milk'], diet: ['vegetarian'] },
        ],
      },
      {
        name: l('Do kawy', 'With your coffee', 'Con il caffè'),
        items: [
          { name: l('Sernik', 'Baked cheesecake', 'Cheesecake al forno'), note: none, priceGrosze: 1_900, allergens: ['milk', 'eggs', 'gluten'], diet: ['vegetarian'] },
          { name: l('Kanapka z pastą z ciecierzycy', 'Hummus sandwich', 'Panino con hummus'), note: none, priceGrosze: 2_400, allergens: ['gluten', 'sesame'], diet: ['vegan'] },
        ],
      },
    ],
  },
  {
    slug: 'pizzeria-przyklad', stand: 'TEST33BB', name: 'Pizzeria Przykład', kind: 'restaurant',
    tagline: l('Ciasto dojrzewa dwie doby', 'Dough that rests for two days', 'Impasto a lunga lievitazione, 48 ore'),
    about: l(
      'Lokal wymyślony na potrzeby pokazu. Tak wygląda strona restauracji, która przyjmuje rezerwacje w TAPI.',
      'A place invented for this preview. This is what a restaurant taking bookings on TAPI looks like.',
      'Un locale inventato per questa anteprima. Così appare un ristorante che accetta prenotazioni su TAPI.',
    ),
    address: 'ul. Przykładowa 7, Kraków', district: 'Podgórze', lat: 50.0463, lng: 19.9531, priceLevel: 2,
    week: { ...everyDay('12:00', '22:00'), 1: [], 5: [{ open: '12:00', close: '00:00' }], 6: [{ open: '12:00', close: '00:00' }] },
    photos: [photo('pizza-1', '#4a2f1d'), photo('pizza-2', '#2a1a12')],
    bookings: true,
    offer: {
      title: l('Lemoniada do pizzy', 'A lemonade with your pizza', 'Una limonata con la pizza'),
      terms: l('Do jednej pizzy jedna lemoniada.', 'One lemonade per pizza.', 'Una limonata per ogni pizza.'),
      cost: 200, photo: photo('oferta-lemoniada', '#d9d2b0'),
    },
    menu: [
      {
        name: l('Pizza', 'Pizza', 'Pizza'),
        items: [
          { name: l('Margherita', 'Margherita', 'Margherita'), note: l('Pomidory, mozzarella, bazylia', 'Tomato, mozzarella, basil', 'Pomodoro, mozzarella, basilico'), priceGrosze: 3_400, allergens: ['gluten', 'milk'], diet: ['vegetarian'] },
          { name: l('Marinara', 'Marinara', 'Marinara'), note: l('Pomidory, czosnek, oregano', 'Tomato, garlic, oregano', 'Pomodoro, aglio, origano'), priceGrosze: 2_900, allergens: ['gluten'], diet: ['vegan'] },
        ],
      },
    ],
  },
  {
    slug: 'lodziarnia-przyklad', stand: 'TEST44CC', name: 'Lodziarnia Przykład', kind: 'sweets',
    tagline: l('Osiem smaków, codziennie inne', 'Eight flavours, new ones every day', 'Otto gusti, ogni giorno diversi'),
    about: none,
    address: 'ul. Przykładowa 12, Kraków', district: 'Stare Miasto', lat: 50.0609, lng: 19.9389, priceLevel: 1,
    week: everyDay('11:00', '21:00'),
    photos: [photo('lody-1', '#d7c3b4')],
    bookings: false, offer: null, menu: [],
  },
];

const refOf = (s: Sample): VenueRef => ({ id: `demo-${s.slug}`, slug: s.slug, name: s.name, kind: s.kind, cover: s.photos[0] ?? null });
const offerOf = (s: Sample): Offer | null =>
  s.offer && {
    id: `demo-oferta-${s.slug}`, venue: refOf(s), title: s.offer.title, terms: s.offer.terms, reward: { type: 'gift' }, photo: s.offer.photo,
    cost: s.offer.cost, validTo: null, window: null, left: null, my: { canClaim: false, why: 'sign_in' },
  };
const cardOf = (s: Sample): VenueCard => ({
  ...refOf(s), tagline: s.tagline, address: s.address, district: s.district, lat: s.lat, lng: s.lng, priceLevel: s.priceLevel,
  moods: [], open: openState(s.week), rating: null, distanceM: null,
  offer: s.offer && { id: `demo-oferta-${s.slug}`, title: s.offer.title, cost: s.offer.cost },
  stories: 'none', takesBookings: s.bookings, sponsored: false, saved: false, visits: 0,
});

const concert = (): EventDetail | null => {
  const s = SAMPLES[1];
  return s
    ? {
        id: 'demo-koncert', title: l('Wieczór akustyczny', 'Acoustic night', 'Serata acustica'), kind: 'music',
        startsAt: moment(3, '19:30'), endsAt: moment(3, '21:30'), priceGrosze: 0, venue: refOf(s),
        place: { name: s.name, address: s.address, lat: s.lat, lng: s.lng }, distanceM: null, cover: photo('wydarzenie-koncert', '#1d1524'),
        cancelled: false, saved: false, ticketUrl: null,
        about: l('Wydarzenie wymyślone na potrzeby pokazu.', 'An event invented for this preview.', 'Un evento inventato per questa anteprima.'),
      }
    : null;
};

const detailOf = (s: Sample): VenueDetail => {
  const offer = offerOf(s);
  const event = concert();
  return {
    ...cardOf(s), about: s.about, phone: null, links: { website: null, instagram: null, facebook: null, googleReview: null },
    photos: s.photos, timezone: zone, week: s.week, exceptions: [], offers: offer ? [offer] : [],
    events: event && event.venue?.slug === s.slug ? [event] : [], hasMenu: s.menu.length > 0,
    booking: s.bookings ? { maxParty: BOOKING.settings.maxParty, lastDate: moment(BOOKING.daysAhead, '12:00').slice(0, 10) } : null,
    preview: false, my: { lastVisitAt: null, nextTapAt: null, canReview: false, review: null },
  };
};
const menuOf = (s: Sample): MenuSection[] =>
  s.menu.map((section, i) => ({
    id: `${s.slug}-${i}`, name: section.name,
    items: section.items.map((item, j) => ({ ...item, id: `${s.slug}-${i}-${j}`, discount: null, photo: null, available: true, alcohol: false })),
  }));

const missing = (): never => { throw new ApiError('not_found', {}); };
const find = (test: (s: Sample) => boolean): Sample => SAMPLES.find(test) ?? missing();

type Answers = { [M in SiteRead]: (args: Parameters<SiteData['read']>[1] & object) => unknown };
const answers = {
  'venues.get': (a) => detailOf(find((s) => ('slug' in a && s.slug === a.slug) || ('venueId' in a && refOf(s).id === a.venueId))),
  'venues.list': () => ({ items: SAMPLES.map(cardOf), cursor: null }),
  'venues.menu': (a) => menuOf(find((s) => 'venueId' in a && refOf(s).id === a.venueId)),
  'events.list': () => ({ items: [concert()].filter((e) => e !== null), cursor: null }),
  'events.get': (a) => { const e = concert(); return e && 'eventId' in a && a.eventId === e.id ? e : missing(); },
  'reviews.list': () => ({ items: [], cursor: null }),
  'tap.preview': (a) => {
    const s = find((x) => 'code' in a && x.stand === cleanCode(String(a.code)));
    return { venue: cardOf(s), offer: offerOf(s), points: POINTS.visit + POINTS.firstVisit, nextTapAt: null };
  },
  // Nobody is invited anywhere without a database.
  'invites.preview': missing,
  'plans.get': missing,
} satisfies Answers;

export const demo: SiteData = {
  mode: 'demo',
  read: async (method, args) => answers[method](args) as ResultOf<typeof method>,
};
