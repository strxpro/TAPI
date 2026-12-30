/** Venues, stands, events, stories and places of the city, all counted from today. */
import type { DateKey, EventKind, L10n, Mood, InterestId, Weekday } from '../../contract';
import { BOOKING, CITY } from '../../../config/business';
import type { EventRow, SpotRow } from '../schema';
import type { BaseRows } from '../store';
import { DAY, HOUR, addDays, instant, iso, weekdayOf } from '../time';
import { samplePhoto, type SampleId } from './photos';
import { VENUES, l } from './venues';

export interface Calendar {
  now: number;
  today: DateKey;
  /** The first such day, today counted when `from` is 0. */
  next(days: readonly Weekday[], from?: number): DateKey;
}
/** Moved two doors away and got a longer name: guests see the old ones until somebody checks. */
export const CHANGE = { venue: 'trzask', to: { name: 'Trzask i Szum', address: 'ul. Krakowska 145, Kraków', lat: null, lng: null }, hours: 9 } as const;
export const venueId = (key: string): string => `v-${key}`;

function venues({ now, today }: Calendar): BaseRows {
  const created = (n: number) => iso(instant(addDays(today, -150 + n * 9), '10:00'));
  return {
    venues: VENUES.map((v, n) => ({
      id: venueId(v.key), demo: true, slug: v.name.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/\p{Mn}/gu, '').replace(/[^a-z0-9]+/g, '-'),
      name: v.name, kind: v.kind, tagline: v.tagline, about: v.about, address: `${v.street}, Kraków`, district: v.district, lat: v.lat, lng: v.lng,
      timezone: CITY.timezone,
      // Nobody can have a number that starts with 000.
      phone: `+48 12 000 00 ${String(n + 11)}`,
      links: { website: `https://example.com/${v.key}`, instagram: null, facebook: null, googleReview: null },
      priceLevel: v.price, moods: v.moods, photos: v.photos.map(samplePhoto), week: v.week, exceptions: [], closedOn: null, hidden: false, status: 'verified',
      inReview: false, statement: null, application: null, pendingChange: v.key === CHANGE.venue ? CHANGE.to : null,
      booking: { ...BOOKING.settings, enabled: v.seats !== undefined, seats: v.seats ?? BOOKING.settings.seats },
      plan: v.plan, planBy: v.plan === 'base' ? null : v.key === 'zorzyk' ? 'trial' : 'paid',
      planUntil: v.plan === 'base' ? null : iso(instant(addDays(today, v.key === 'zorzyk' ? 18 : 20 + n * 3), '12:00')),
      monthGrosze: v.plan === 'vip' ? 19_900 : v.plan === 'pro' && v.key !== 'zorzyk' ? 7_900 : 0,
      trialUsedAt: v.plan === 'base' ? null : created(n), remindedOf: null,
      founderUntil: v.plan === 'pro' && v.key !== 'zorzyk' ? iso(instant(addDays(today, 200 + n), '12:00')) : null,
      createdAt: created(n), publicSince: created(n), removedAt: null,
    })),
    menus: VENUES.map((v) => ({
      id: venueId(v.key), demo: true,
      sections: v.menu.map((section, s) => ({
        id: `m-${v.key}-${s}`, name: section.name,
        items: section.items.map((item, i) => ({
          id: `m-${v.key}-${s}-${i}`, name: item.name, note: item.note ?? l('', '', ''), priceGrosze: item.zl * 100,
          discount: item.was ? { regularGrosze: item.was.zl * 100, lowest30Grosze: item.was.lowest * 100 } : null,
          allergens: item.allergens, diet: item.diet ?? [], photo: null, available: !item.soldOut, alcohol: false,
        })),
      })),
    })),
    stands: VENUES.map((v) => ({ id: `stand-${v.key}`, demo: true, venueId: venueId(v.key), type: v.plan === 'base' ? 'qr' : 'stand', code: v.code, active: true, lastTapAt: null, orderId: null })),
    offers: VENUES.flatMap((v) => v.offers.map((offer, n) => ({
      id: `o-${offer.id}`, demo: true as const, venueId: venueId(v.key), title: offer.title, terms: offer.terms, reward: offer.reward,
      photo: offer.photo ? samplePhoto(offer.photo) : null, cost: offer.cost, stock: offer.stock ?? null, perGuest: offer.perGuest ?? null, validFrom: null,
      validTo: n === 0 ? null : iso(instant(addDays(today, 21), '23:59')), window: offer.window ?? null, published: true, paused: false,
      createdAt: iso(now - (20 + n) * DAY), removedAt: null,
    }))),
  };
}

type SampleEvent = [id: string, venue: string | null, kind: EventKind, date: DateKey, from: string, to: string, zl: number, cover: SampleId, title: L10n, about: L10n, place?: EventRow['place']];

function events(calendar: Calendar): EventRow[] {
  const { today, next, now } = calendar;
  const list: SampleEvent[] = [
    ['spacer', null, 'other', today, '18:00', '20:00', 0, 'miasto-wisla', l('Spacer nad Wisłą po zmroku', 'A walk by the river after dark', 'Passeggiata sul fiume dopo il tramonto'),
      l('Idziemy powoli od kładki pod Wawel. Weź coś ciepłego w kubku.', 'A slow walk from the footbridge to Wawel. Bring something warm in a cup.', 'Una camminata lenta dalla passerella al Wawel. Porta qualcosa di caldo in una tazza.'),
      { name: 'Kładka Bernatka', address: 'Bulwar Wołyński, Kraków', lat: 50.04663, lng: 19.94777 }],
    ['jazz', 'lomot', 'music', next([5, 6], 1), '20:00', '23:30', 40, 'wydarzenie-koncert', l('Kwartet Mokra Włoszczyzna', 'The Wet Soup Greens Quartet', 'Quartetto Verdure da Brodo'),
      l('Czworo ludzi, jeden kontrabas i żadnych planów na bis. Jazz, przy którym da się tupać.', 'Four people, one double bass and no plan for an encore. Jazz you can stamp your feet to.', 'Quattro persone, un contrabbasso e nessun piano per il bis. Jazz da battere il piede.')],
    ['deta', 'lomot', 'party', next([3, 4], 1), '20:30', '23:59', 25, 'scena-2', l('Orkiestra dęta kontra piwnica', 'Brass band versus cellar', 'Banda di ottoni contro cantina'),
      l('Dwanaście trąbek w pomieszczeniu na sto osób. Zatyczki rozdajemy przy wejściu.', 'Twelve trumpets in a room for a hundred. Earplugs at the door.', 'Dodici trombe in una stanza per cento persone. Tappi per le orecchie all’ingresso.')],
    ['kolo', 'zorzyk', 'workshop', next([6, 7], 1), '10:00', '12:00', 60, 'kawiarnia-2', l('Warsztat: serduszko w mleku', 'Workshop: a heart in the milk', 'Corso: un cuore nel latte'),
      l('Uczymy się rysować mlekiem. Nieudane wypijamy.', 'We learn to draw with milk. The failures get drunk.', 'Impariamo a disegnare con il latte. Gli errori si bevono.')],
    ['film', null, 'film', next([5, 6, 7], 2), '19:30', '21:45', 15, 'wydarzenie-film', l('Kino nieme z pianinem', 'Silent film with live piano', 'Cinema muto con pianoforte dal vivo'),
      l('Stara komedia, pianino na żywo i ciastko w cenie biletu.', 'An old comedy, a live piano and a biscuit included in the ticket.', 'Una vecchia commedia, un pianoforte dal vivo e un biscotto incluso nel biglietto.'),
      { name: 'Sala Pod Rzutnikiem', address: 'ul. Zamoyskiego 99, Kraków', lat: 50.0427, lng: 19.9441 }],
    ['targ', null, 'market', next([6, 7], 1), '09:00', '14:00', 0, 'wydarzenie-targ', l('Targ sąsiedzki', 'Neighbours’ market', 'Mercato di quartiere'),
      l('Warzywa, sery, miody i jedna pani z najlepszymi ogórkami w dzielnicy.', 'Vegetables, cheese, honey and one lady with the best pickles in the district.', 'Verdure, formaggi, miele e una signora con i migliori cetriolini del quartiere.'),
      { name: 'Rynek Podgórski', address: 'Rynek Podgórski, Kraków', lat: 50.0448, lng: 19.9493 }],
    ['czytanie', 'wieloryb', 'art', next([2, 3, 4], 1), '18:00', '19:30', 0, 'ksiazki-2', l('Głośne czytanie na kanapie', 'Reading aloud on the sofa', 'Letture ad alta voce sul divano'),
      l('Każdy czyta jedną stronę. Można też tylko słuchać.', 'Everyone reads one page. Just listening is fine too.', 'Ognuno legge una pagina. Si può anche solo ascoltare.')],
    ['knedle', 'hortensja', 'food', next([6, 7], 1), '14:00', '17:00', 30, 'ogrod-1', l('Wielkie lepienie knedli', 'The great dumpling afternoon', 'Il grande pomeriggio degli gnocchi ripieni'),
      l('Lepimy razem, jemy razem, resztę zabierasz do domu.', 'We make them together, eat them together, and you take the rest home.', 'Si preparano insieme, si mangiano insieme, il resto lo porti a casa.')],
    ['ciasto', 'zarko', 'workshop', addDays(today, 9), '17:00', '19:00', 80, 'pizza-2', l('Zrób własną pizzę', 'Make your own pizza', 'Fai la tua pizza'),
      l('Rzucamy ciastem, czasem też o sufit. Fartuchy mamy.', 'We throw dough, sometimes at the ceiling. Aprons provided.', 'Lanciamo l’impasto, a volte fino al soffitto. I grembiuli li abbiamo noi.')],
  ];
  return list.map(([id, venue, kind, date, from, to, zl, cover, title, about, place], n) => ({
    id: `e-${id}`, demo: true, venueId: venue === null ? null : venueId(venue), title, about, kind, startsAt: iso(instant(date, from)), endsAt: iso(instant(date, to)),
    priceGrosze: zl * 100, ticketUrl: null, cover: samplePhoto(cover), place: place ?? null, cancelled: false, createdAt: iso(now - (6 + n) * DAY), removedAt: null,
  }));
}

function stories({ now, today }: Calendar): BaseRows['stories'] {
  /** This morning, and never in the future. */
  const published = (time: string) => Math.min(instant(today, time), now - HOUR);
  const list: [venue: string, time: string, photo: SampleId, text: L10n, action: { to: 'offer' | 'event'; id: string } | null, views: number][] = [
    ['zorzyk', '08:10', 'kawiarnia-1', l('Dziś w młynku Etiopia. Pachnie jak herbata z brzoskwinią.', 'Ethiopia in the grinder today. Smells like peach tea.', 'Oggi nel macinino c’è l’Etiopia. Profuma di tè alla pesca.'), { to: 'offer', id: 'o-zorzyk-kawa' }, 41],
    ['zorzyk', '09:30', 'kawiarnia-2', l('Uczymy rysować mlekiem. Zostało kilka miejsc.', 'We teach milk drawing. A few places left.', 'Insegniamo a disegnare con il latte. Restano pochi posti.'), { to: 'event', id: 'e-kolo' }, 28],
    ['kromus', '06:40', 'piekarnia-1', l('Druga blacha croissantów właśnie wyszła.', 'The second tray of croissants is just out.', 'È appena uscita la seconda teglia di croissant.'), null, 63],
    ['siorb', '02:15', 'ramen-1', l('Nocna zmiana pozdrawia tych, którzy nie śpią.', 'The night shift salutes everyone still awake.', 'Il turno di notte saluta chi non dorme.'), { to: 'offer', id: 'o-siorb-jajko' }, 87],
    ['lomot', '11:00', 'scena-1', l('Próba dźwięku. Sąsiedzi już wiedzą.', 'Sound check. The neighbours already know.', 'Prova suono. I vicini lo sanno già.'), { to: 'event', id: 'e-jazz' }, 120],
    ['hortensja', '10:20', 'ogrod-2', l('Żarówki policzone: sto cztery.', 'Bulbs counted: one hundred and four.', 'Lampadine contate: centoquattro.'), null, 35],
  ];
  return list.map(([venue, time, photo, text, action, baseViews], n) => ({
    id: `s-${venue}-${n}`, demo: true, venueId: venueId(venue), photo: samplePhoto(photo), text, action, publishedAt: iso(published(time)),
    expiresAt: iso(published(time) + DAY), removedAt: null, baseViews,
  }));
}

function spots(): SpotRow[] {
  const list: [id: string, name: L10n, note: L10n, lat: number, lng: number, address: string, stay: number, moods: Mood[], interests: InterestId[], cover: SampleId | null][] = [
    ['planty', l('Planty', 'Planty park ring', 'I giardini Planty'), l('Zielony pierścień wokół Starego Miasta', 'The green ring around the Old Town', 'L’anello verde intorno alla Città Vecchia'), 50.0594, 19.9331, 'Planty, Kraków', 30, ['calm', 'outdoors', 'romantic'], [], null],
    ['rynek', l('Rynek Główny', 'Main Square', 'Piazza del Mercato'), l('Usiądź pod pomnikiem i popatrz na ludzi', 'Sit by the monument and watch people', 'Siediti sotto il monumento e guarda la gente'), 50.0617, 19.9373, 'Rynek Główny, Kraków', 40, ['culture', 'outdoors'], ['art'], 'miasto-mariacki'],
    ['wawel', l('Wzgórze Wawelskie', 'Wawel Hill', 'Collina del Wawel'), l('Dziedzińce i widok na zakole Wisły', 'Courtyards and a view of the river bend', 'Cortili e vista sull’ansa della Vistola'), 50.0541, 19.9354, 'Wawel, Kraków', 60, ['culture', 'romantic', 'outdoors'], ['art'], 'miasto-wawel'],
    ['kladka', l('Kładka Bernatka', 'Bernatka Footbridge', 'Passerella Bernatka'), l('Akrobaci wiszący nad rzeką', 'Acrobats hanging over the river', 'Acrobati sospesi sul fiume'), 50.0466, 19.9478, 'Bulwar Wołyński, Kraków', 20, ['romantic', 'outdoors', 'calm'], [], 'miasto-wisla'],
    ['krakus', l('Kopiec Krakusa', 'Krakus Mound', 'Tumulo di Krakus'), l('Najlepszy zachód słońca w mieście', 'The best sunset in town', 'Il tramonto più bello della città'), 50.0381, 19.9585, 'ul. Maryewskiego, Kraków', 45, ['outdoors', 'romantic', 'calm'], [], 'miasto-panorama'],
  ];
  return list.map(([id, name, note, lat, lng, address, stayMin, moods, interests, cover]) => ({
    id: `spot-${id}`, demo: true, name, note, lat, lng, address, priceGrosze: 0, stayMin, moods, interests, week: null, cover: cover ? samplePhoto(cover) : null, active: true,
  }));
}

export const citySeed = (calendar: Calendar): BaseRows => ({ ...venues(calendar), events: events(calendar), stories: stories(calendar), spots: spots() });

export function calendarFor(now: number, today: DateKey): Calendar {
  return {
    now, today,
    next(days, from = 0) {
      for (let n = from; ; n++) {
        const date = addDays(today, n);
        if (days.includes(weekdayOf(date))) return date;
      }
    },
  };
}
