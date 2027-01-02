/** Invented people, what they did, and the history of the sample account. */
import type { DateKey, Id, InterestId, Locale } from '../../contract';
import { BOOKING, COUPON, POINTS, TERMS, fogCell } from '../../../config/business';
import type { BookingRow, PersonRow, RoomMessageRow, TapRow } from '../schema';
import type { BaseRows } from '../store';
import { levelFor, streakBonus, streakOf } from '../rules/people';
import { memberId, revealFor } from '../rules/rooms';
import { DAY, HOUR, MINUTE, addDays, instant, iso, ms, toLocal, weekdayOf } from '../time';
import { bookingVars } from '../rules/bookings';
import { keepCapsule } from '../rules/capsules';
import { notify } from '../rules/notify';
import type { Ctx } from '../context';
import { venueId, type Calendar } from './city';
import { faceOf } from './faces';
import { samplePhoto, type SampleId } from './photos';
import { toldBy } from './told';
import { VENUES, type SampleVenue } from './venues';

/** The sample account of the „Pokaz” sheet. The row itself appears when somebody opens it; its history waits here. */
export const FIRST_PERSON: Id = 'p-first';
/** Zorzyk is theirs, in Ulep they work: both sides of the business world on one phone. */
export const FIRST_VENUES = { pro: venueId('zorzyk'), base: venueId('ulep') } as const;

/** What friends see of each other: the first name. The surname is a field of its own, and nobody else ever gets it. Nobody here is called like the sample account. */
const FRIENDS = { ola: 'Hania', kuba: 'Bartek', mati: 'Mati', zosia: 'Zosia' } as const;
const OTHERS = {
  hortek: 'Hortensjusz Wąs', bronka: 'Bronka Kapsel', zenobia: 'Zenobia Pędzel', gustaw: 'Gustaw Rondel', lucjan: 'Lucjan Precel', pelagia: 'Pelagia Kompas',
  tytus: 'Tytus Parasol', eulalia: 'Eulalia Guzik',
} as const;
const NAMES = { ...FRIENDS, ...OTHERS };
type Key = keyof typeof NAMES;
const pid = (key: string): Id => `p-${key}`;
/** Whoever is named here said yes to offers, in their language and with what they like, so the filters of a message to guests have something to count. */
const SAID_YES: Partial<Record<Key, readonly [Locale, readonly InterestId[]]>> = {
  ola: ['pl', ['coffee', 'books', 'dates']], kuba: ['pl', ['live_music', 'drinks', 'vinyl']], zosia: ['pl', ['pizza', 'art', 'sweets']],
  hortek: ['pl', ['coffee', 'breakfast']], gustaw: ['it', ['dinner', 'pizza', 'markets']], pelagia: ['en', ['trips', 'sights', 'coffee']], tytus: ['en', ['cinema', 'street_food']],
};

export const person = (key: string, name: string, joined: string, isAdmin = false): PersonRow => ({
  id: pid(key), demo: true, email: `${key}@example.com`, name, ...faceOf(key), locale: SAID_YES[key as Key]?.[0] ?? 'pl', interests: [...(SAID_YES[key as Key]?.[1] ?? [])], createdAt: joined,
  terms: TERMS.guest, bizTerms: null, offersConsent: key in SAID_YES, ...(key in NAMES && { handle: key === 'ola' ? 'hania' : key === 'kuba' ? 'bartek' : key }),
  privacy: { friendsSeeVisits: key === 'ola' || key === 'kuba', inFriendsRanking: true }, notify: { bookings: true, points: true, social: true }, isAdmin, blocked: null, deletion: null, lastSeenAt: null, ...toldBy(key),
});

export type Visit = [daysAgo: number, venue: string, time: string];
/**
 * Always 1 + 7n days ago, so that the weeks in a row, and with them the points, are the same on every day. Yesterday had three
 * places: that day is on the postcard of the day (guest/pocztowka).
 */
const MY_VISITS: Visit[] = [
  [29, 'zarko', '18:20'], [29, 'galgan', '19:45'], [22, 'siorb', '20:10'], [15, 'zarko', '19:30'], [15, 'mlask', '21:10'],
  [8, 'wieloryb', '16:40'], [8, 'siorb', '21:15'], [1, 'kromus', '08:35'], [1, 'trzask', '12:10'], [1, 'galgan', '15:20'],
];

/** Who said „Idę”, in this order. */
const GOING: readonly (readonly [Key, string])[] = [
  ['zosia', 'spacer'], ['tytus', 'spacer'], ['kuba', 'jazz'], ['mati', 'jazz'], ['eulalia', 'targ'], ['ola', 'czytanie'], ['hortek', 'czytanie'],
];

type SampleReview = [who: Key, venue: string, daysAgo: number, stars: 1 | 2 | 3 | 4 | 5, text: string, reply?: string];
const REVIEWS: SampleReview[] = [
  ['hortek', 'zorzyk', 12, 5, 'Przelew tak dobry, że zapomniałem o cukrze. Okno od rana całe w słońcu.', 'Dziękujemy! Miejsce przy oknie czeka.'],
  ['bronka', 'zorzyk', 20, 4, 'Sernik obłędny, ale o dziesiątej trudno o stolik.'],
  ['kuba', 'zorzyk', 33, 5, 'Wpadłem na pięć minut, wyszedłem po dwóch godzinach.'],
  ['zenobia', 'kromus', 6, 5, 'Croissant chrupie tak, że słychać go na przystanku.'],
  ['lucjan', 'kromus', 15, 4, 'Najlepszy zakwas w okolicy. Przyjdź przed jedenastą, potem pusto.'],
  ['ola', 'kromus', 27, 5, 'Bułka z cynamonem naprawiła mi poniedziałek.'],
  ['pelagia', 'knotek', 11, 5, 'Kaczka z wiśnią i te świece. Rozmawialiśmy szeptem, sami nie wiemy czemu.'],
  ['gustaw', 'knotek', 25, 4, 'Karta krótka, ale każda rzecz przemyślana. Trochę ciemno na zdjęcia.', 'Ciemno z premedytacją. Dzięki za wizytę!'],
  ['tytus', 'siorb', 5, 5, 'Trzecia w nocy, deszcz i miska tantanmen. Więcej nie trzeba.'],
  ['eulalia', 'siorb', 18, 4, 'Bulion świetny, miejsca mało, łokcie sąsiada w pakiecie.'],
  ['mati', 'siorb', 31, 5, 'Wersja z kalafiorem lepsza niż z mięsem, a jem mięso.'],
  ['bronka', 'zarko', 9, 5, 'Salami z miodem brzmi dziwnie i smakuje genialnie.'],
  ['hortek', 'zarko', 22, 4, 'Dobre ciasto, przypalone tam, gdzie trzeba.'],
  ['zosia', 'galgan', 7, 5, 'Smak-niespodzianka to był ogórek z limonką. Wracam jutro.'],
  ['gustaw', 'galgan', 40, 4, 'Karmel naprawdę słony. Kolejka na pół ulicy, ale idzie szybko.'],
  ['lucjan', 'trzask', 14, 5, 'Wyszedłem z trzema płytami i sierścią kota na swetrze.'],
  ['ola', 'trzask', 29, 4, 'Z pudła w ciemno trafiłam na polkę. Leci już drugi tydzień.'],
  ['pelagia', 'wieloryb', 8, 5, 'Półka „na deszczowe popołudnie” to najlepszy pomysł w mieście.'],
  ['tytus', 'wieloryb', 21, 5, 'Kanapa wciąga. Dosłownie, ktoś musiał mnie wyciągnąć.', 'Wieloryb też lubi z niej nie wstawać.'],
  ['mati', 'mlask', 10, 5, 'Pięć serwetek to minimum. Bierz podwójnego.'],
  ['eulalia', 'mlask', 24, 3, 'Burger bardzo dobry, frytki tym razem letnie.', 'Dzięki, że piszesz. Następne frytki na nasz koszt pilnowania.'],
  ['zenobia', 'hortensja', 13, 5, 'Trudno znaleźć, jeszcze trudniej wyjść. Pies zadowolony bardziej niż ja.'],
  ['zosia', 'hortensja', 26, 4, 'Koce, żarówki i kompot jak u babci.'],
  ['tytus', 'lomot', 19, 5, 'Dęta orkiestra w piwnicy. Nadal mi dzwoni w uszach, polecam.'],
  ['kuba', 'lomot', 34, 4, 'Dźwięk mocny, ludzie w porządku. Weź zatyczki.'],
  ['eulalia', 'ulep', 17, 5, 'Mój kubek stoi krzywo i jestem z niego dumna.'],
  ['gustaw', 'ulep', 36, 4, 'Spokój, glina i dobra herbata. Kurs mógłby trwać dłużej.'],
];
/** Visits without a review: the ranking of friends needs somebody to race with. */
const FRIEND_VISITS: [Key, Visit[]][] = [
  ['ola', [[3, 'zarko', '18:00'], [10, 'wieloryb', '16:00'], [17, 'mlask', '19:00'], [24, 'siorb', '20:00'], [24, 'hortensja', '17:00']]],
  ['kuba', [[1, 'siorb', '22:00'], [8, 'mlask', '20:00']]],
  ['mati', [[4, 'zarko', '19:00']]],
  ['zosia', [[5, 'kromus', '08:00'], [12, 'trzask', '15:00']]],
];

/** The same sums as `tap.checkIn` makes, one visit after another. */
export function history(personId: Id, visits: Visit[], today: DateKey, places: SampleVenue[] = VENUES): Pick<Required<BaseRows>, 'taps' | 'ledger'> {
  const taps: TapRow[] = [];
  const ledger: BaseRows['ledger'] & object = [];
  const moments = visits.map(([days, venue, time]) => ({ venue, at: instant(addDays(today, -days), time) })).sort((a, b) => a.at - b.at);
  let earnedSoFar = 0;
  moments.forEach(({ venue, at }, n) => {
    const place = places.find(({ key }) => key === venue);
    if (!place) throw new Error(`no sample venue ${venue}`);
    const here = taps.filter((tap) => tap.venueId === venueId(venue)).length;
    const parts: TapRow['parts'] = [{ reason: 'visit', points: POINTS.visit }];
    if (!here) parts.push({ reason: 'first_visit', points: POINTS.firstVisit });
    const bonus = streakBonus(streakOf(taps, at));
    if (bonus) parts.push({ reason: 'streak', points: bonus });
    const earned = parts.reduce((sum, { points }) => sum + points, 0);
    const cell = fogCell(place.lat, place.lng);
    const id = `t-${personId}-${n}`;
    taps.push({
      id, demo: true, personId, venueId: venueId(venue), at: iso(at), test: false, earned, parts, visitNo: here + 1, cell,
      cellIsNew: !taps.some((tap) => tap.cell === cell), levelUp: levelFor(earnedSoFar + earned).level > levelFor(earnedSoFar).level,
    });
    earnedSoFar += earned;
    for (const { reason, points } of parts) ledger.push({ id: `l-${personId}-${n}-${reason}`, demo: true, personId, at: iso(at), points, reason, venueId: venueId(venue), note: null });
  });
  return { taps, ledger };
}

function booking(id: string, venue: string, date: DateKey, time: string, party: number, more: Partial<BookingRow>, createdAt: string): BookingRow {
  const start = instant(date, time);
  return {
    id: `b-${id}`, demo: true, venueId: venueId(venue), personId: FIRST_PERSON, source: 'app', status: 'confirmed', date, time, startsAt: iso(start),
    endsAt: iso(start + BOOKING.settings.stayMin * MINUTE), party, name: 'Gość', phone: null, note: null, staffNote: null, reason: null, cancelledBy: null,
    createdAt, changedAt: createdAt, reminded: false, ...more,
  };
}

function rooms({ now, next, today }: Calendar): BaseRows {
  const friday = next([5], 1);
  const startsAt = instant(friday, '19:00');
  const created = now - 26 * HOUR;
  const talk: [Key | 'first', number, RoomMessageRow['content']][] = [
    ['ola', 0, { type: 'info', info: 'created', venueId: null }],
    ['kuba', 20, { type: 'info', info: 'joined', venueId: null }],
    ['first', 32, { type: 'info', info: 'joined', venueId: null }],
    ['ola', 40, { type: 'text', text: 'To co, piątek? Tylko nie znowu u mnie w kuchni.' }],
    ['kuba', 44, { type: 'text', text: 'Jestem za czymś, co można siorbać.' }],
    ['kuba', 45, { type: 'venue', venueId: venueId('siorb') }],
    ['zosia', 300, { type: 'info', info: 'joined', venueId: null }],
    ['zosia', 310, { type: 'text', text: 'A ja za piecem. Jest zimno i mam na to argumenty.' }],
    ['ola', 1_440, { type: 'text', text: 'Głosujcie, bo zaraz zagłosuję za wszystkich.' }],
  ];
  const past = instant(addDays(today, -6), '18:00');
  const members = (roomId: string, joined: number, list: [Key | 'first', string | null, number][]) => list.map(([who, vote, readNo], n) => {
    const personId = who === 'first' ? FIRST_PERSON : pid(who);
    return { id: memberId(roomId, personId), demo: true as const, roomId, personId, owner: n === 0, joinedAt: iso(joined + n * 16 * MINUTE), readNo, voteId: vote === null ? null : venueId(vote) };
  });
  const photos: [Key, SampleId, number][] = [['ola', 'wydarzenie-targ', 1], ['mati', 'miasto-wisla', 2], ['ola', 'ogrod-1', 3]];
  return {
    rooms: [
      { id: 'r-piatek', demo: true, name: 'Piątek, w końcu', startsAt: iso(startsAt), revealAt: iso(revealFor(startsAt)), code: 'PATEK234', createdAt: iso(created), venueIds: [venueId('siorb'), venueId('zarko')], revealed: false },
      { id: 'r-spacer', demo: true, name: 'Spacer z przystankami', startsAt: iso(past), revealAt: iso(revealFor(past)), code: 'SPACER77', createdAt: iso(past - 2 * DAY), venueIds: [], revealed: true },
    ],
    roomMembers: [
      ...members('r-piatek', created, [['ola', null, 9], ['kuba', 'siorb', 9], ['first', null, 7], ['zosia', 'zarko', 9]]),
      ...members('r-spacer', past - 2 * DAY, [['mati', null, 1], ['ola', null, 1], ['first', null, 1]]),
    ],
    roomMessages: [
      ...talk.map(([who, minutes, content], n): RoomMessageRow => ({ id: `rm-piatek-${n + 1}`, demo: true, roomId: 'r-piatek', no: n + 1, personId: who === 'first' ? FIRST_PERSON : pid(who), at: iso(created + minutes * MINUTE), key: null, content })),
      { id: 'rm-spacer-1', demo: true, roomId: 'r-spacer', no: 1, personId: pid('mati'), at: iso(past - 2 * DAY), key: null, content: { type: 'info', info: 'created', venueId: null } },
    ],
    roomPhotos: photos.map(([who, photo, hours], n) => ({ id: `rp-${n}`, demo: true, roomId: 'r-spacer', personId: pid(who), at: iso(past + hours * HOUR), photo: samplePhoto(photo) })),
  };
}

export function peopleSeed(calendar: Calendar): BaseRows {
  const { today } = calendar;
  const at = (daysAgo: number, time: string) => iso(instant(addDays(today, -daysAgo), time));
  const visitsBy = new Map<Key, Visit[]>(FRIEND_VISITS);
  for (const [who, venue, days] of REVIEWS) visitsBy.set(who, [...(visitsBy.get(who) ?? []), [days, venue, '19:30']]);
  const all = [history(FIRST_PERSON, MY_VISITS, today), ...[...visitsBy].map(([who, visits]) => history(pid(who), visits, today))];

  const bookingDay = [2, 3].find((days) => weekdayOf(addDays(today, days)) !== 1) ?? 3;
  const coupon = (id: string, offer: string, venue: string, day: number, time: string, cost: number, status: 'used' | 'expired') => {
    const sample = VENUES.find(({ key }) => key === venue)?.offers.find((one) => one.id === offer);
    if (!sample) throw new Error(`no sample offer ${offer}`);
    const taken = ms(at(day, time));
    return {
      id: `c-${id}`, demo: true as const, personId: FIRST_PERSON, offerId: `o-${offer}`, venueId: venueId(venue), title: sample.title, terms: sample.terms, reward: sample.reward, cost,
      token: `sample-${id}`, code: '', status, createdAt: iso(taken), expiresAt: iso(taken + COUPON.minutes * MINUTE), extended: false, usedAt: status === 'used' ? iso(taken + 3 * MINUTE) : null, usedBy: null,
    };
  };
  const spend = (id: string, day: number, time: string, points: number, reason: 'claim' | 'refund', venue: string) =>
    ({ id: `l-${id}`, demo: true as const, personId: FIRST_PERSON, at: at(day, time), points, reason, venueId: venueId(venue), note: null });
  const saturday = calendar.next([6], 1);

  return {
    people: (Object.keys(NAMES) as Key[]).map((key, n) => person(key, NAMES[key], at(90 - n * 3, '12:00'))),
    members: Object.values(FIRST_VENUES).map((venue, n) => ({
      id: `mb-first-${n}`, demo: true, venueId: venue, personId: FIRST_PERSON, role: n === 0 ? 'owner' : 'staff', access: 'active', since: at(80 - n, '12:00'), decidedAt: at(79 - n, '12:00'), application: null,
      notify: { bookings: true, reviews: true, weeklyReport: true },
    })),
    taps: all.flatMap(({ taps }) => taps),
    ledger: [
      ...all.flatMap(({ ledger }) => ledger),
      spend('lemoniada', 16, '19:40', -200, 'claim', 'zarko'),
      spend('herbata', 9, '16:50', -150, 'claim', 'wieloryb'),
      spend('herbata-zwrot', 9, '17:00', 150, 'refund', 'wieloryb'),
    ],
    claims: [coupon('lemoniada', 'zarko-lemoniada', 'zarko', 16, '19:40', 200, 'used'), coupon('herbata', 'wieloryb-herbata', 'wieloryb', 9, '16:50', 150, 'expired')],
    reviews: REVIEWS.map(([who, venue, days, stars, text, reply], n) => ({
      id: `rv-${n}`, demo: true, venueId: venueId(venue), personId: pid(who), stars, text, visitedOn: addDays(today, -days), at: at(days - 1, '10:15'),
      reply: reply ? { text: reply, at: at(days - 2, '09:00') } : null,
    })),
    friends: (Object.keys(FRIENDS) as Key[]).flatMap((key, n) => [
      { id: `${FIRST_PERSON}:${pid(key)}`, demo: true as const, personId: FIRST_PERSON, friendId: pid(key), since: at(34 - n * 5, '20:00') },
      { id: `${pid(key)}:${FIRST_PERSON}`, demo: true as const, personId: pid(key), friendId: FIRST_PERSON, since: at(34 - n * 5, '20:00') },
    ]),
    saves: [
      ...['knotek', 'hortensja', 'lomot'].map((key, n) => ({
        id: `${FIRST_PERSON}:venue:${venueId(key)}`, demo: true as const, personId: FIRST_PERSON, type: 'venue' as const, thingId: venueId(key), at: at(4 + n, '20:00'),
      })),
      ...GOING.map(([key, event], n) => ({
        id: `${pid(key)}:event:e-${event}`, demo: true as const, personId: pid(key), type: 'event' as const, thingId: `e-${event}`, at: at(1, '09:00'), remind: false, goingAt: iso(ms(at(1, '09:00')) + n * MINUTE),
      })),
    ],
    bookings: [
      booking('kolacja', 'knotek', addDays(today, bookingDay), '19:00', 4, { note: 'Jeśli się da, stolik przy ścianie.' }, at(1, '12:30')),
      booking('pizza', 'zarko', addDays(today, -16), '19:30', 2, { status: 'arrived', reminded: true }, at(18, '18:00')),
      booking('czytanie', 'wieloryb', addDays(today, -9), '16:30', 1, { status: 'arrived', reminded: true }, at(10, '11:00')),
    ],
    plans: [{
      id: 'pl-sobota', demo: true, personId: FIRST_PERSON, name: 'Sobota bez pośpiechu', shareCode: null, createdAt: at(1, '21:00'),
      request: { date: saturday, from: '11:00', to: '20:00', moods: ['calm', 'outdoors'], pace: 'slow', budgetGrosze: null, start: null, seed: 7 },
      stops: [{ type: 'venue', id: venueId('wieloryb') }, { type: 'spot', id: 'spot-rynek' }, { type: 'spot', id: 'spot-kladka' }, { type: 'venue', id: venueId('hortensja') }],
    }],
    ...rooms(calendar),
  };
}

/** Messages that wait for the first person, in the language of the account. */
export function welcomeFirst(ctx: Ctx): void {
  const today = toLocal(ctx.now).date;
  // From now on their days are counted: a sample that moved with the calendar would never be opened.
  for (const row of ctx.db.all('capsules')) if (row.demo) keepCapsule(ctx, row);
  const offer = VENUES.find(({ key }) => key === 'wieloryb')?.offers[0];
  notify(ctx, { to: FIRST_PERSON, kind: 'friend_joined', link: { to: 'friends' }, vars: { name: 'Zosia' }, at: iso(instant(addDays(today, -19), '20:00')) });
  notify(ctx, {
    to: FIRST_PERSON, kind: 'claim_refunded', link: { to: 'points' }, vars: (locale) => ({ points: 150, offer: offer?.title[locale] ?? '' }), at: iso(instant(addDays(today, -9), '17:00')),
  });
  const booking = ctx.db.get('bookings', 'b-kolacja');
  const venue = booking && ctx.db.get('venues', booking.venueId);
  if (booking && venue) notify(ctx, { to: FIRST_PERSON, kind: 'booking_confirmed', link: { to: 'booking', bookingId: booking.id }, vars: bookingVars(booking, venue), at: booking.createdAt });
}
