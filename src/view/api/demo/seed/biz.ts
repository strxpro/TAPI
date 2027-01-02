/**
 * Sixty days in the venues the first person runs, and a quieter life in the others.
 * Every day is drawn from its own date, so yesterday looks the same tomorrow.
 */
import type { DateKey, HHmm, Id, Weekday } from '../../contract';
import { BOOKING, COUPON, POINTS, PRICES, TAP, TERMS, TRIAL, fogCell } from '../../../config/business';
import type { BookingRow, ClaimRow, MemberRow, OfferRow, PersonRow, TapRow, ViewRow } from '../schema';
import type { BaseRows } from '../store';
import { DAY, HOUR, MINUTE, addDays, dateOf, instant, iso, minutesOf, ms, timeOf, weekdayOf, workDayOf } from '../time';
import { venueId, type Calendar } from './city';
import { faceOf } from './faces';
import { OPENED } from './known';
import { toldBy } from './told';
import { VENUES, l, type SampleVenue } from './venues';

const DAYS = 60;

/** Numbers from 0 to 1 that look random and are the same for the same word. */
export function draw(word: string): () => number {
  let state = 2_166_136_261;
  for (const letter of word) state = Math.imul(state ^ letter.charCodeAt(0), 16_777_619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}
const pick = <T>(list: readonly T[], at: number): T => list[Math.min(list.length - 1, Math.floor(at * list.length))] as T;

/* ─── who lives here ─── */

export const samplePerson = (key: string, name: string, joined: string, more: Partial<PersonRow> = {}): PersonRow => ({
  id: `p-${key}`, demo: true, email: `${key}@example.com`, name, ...faceOf(key), locale: 'pl', interests: [], createdAt: joined, terms: TERMS.guest, bizTerms: TERMS.biz, offersConsent: false,
  privacy: { friendsSeeVisits: false, inFriendsRanking: false }, notify: { bookings: true, points: true, social: true }, isAdmin: false, blocked: null, deletion: null, lastSeenAt: null, ...toldBy(key), ...more,
});
export const sampleMember = (id: string, venue: Id, person: Id, role: MemberRow['role'], since: string, more: Partial<MemberRow> = {}): MemberRow => ({
  id: `mb-${id}`, demo: true, venueId: venue, personId: person, role, access: 'active', since, decidedAt: since, application: null,
  notify: { bookings: true, reviews: true, weeklyReport: true }, ...more,
});

/* ─── taps ─── */

interface Rhythm {
  /** Guests on a usual day, Monday first. */
  week: readonly [number, number, number, number, number, number, number];
  /** When people come: the hour and its weight. */
  hours: readonly [hour: number, weight: number][];
}
const RHYTHM: Record<string, Rhythm> = {
  zorzyk: { week: [9, 10, 11, 12, 16, 21, 18], hours: [[8, 5], [9, 7], [10, 7], [11, 5], [12, 3], [13, 3], [14, 3], [15, 5], [16, 5], [17, 3], [18, 1], [19, 1]] },
  ulep: { week: [0, 3, 3, 4, 5, 8, 5], hours: [[11, 3], [12, 4], [13, 4], [14, 3], [15, 3], [16, 4], [17, 3], [18, 1]] },
};
const ELSEWHERE: Rhythm = { week: [2, 2, 3, 3, 4, 5, 4], hours: [[10, 1], [12, 3], [13, 3], [15, 2], [17, 3], [18, 4], [19, 4], [20, 4], [21, 2]] };
/** Has a plan and no taps of its own: the admin should notice it. */
const SILENT = 'knotek';
/** They come again and again, also to other venues. */
const REGULARS = 46;

/** Opening hours of a day in minutes; the night after midnight is left out. */
function openDay(venue: SampleVenue, date: DateKey): { from: number; to: number } | null {
  const range = venue.week[weekdayOf(date)][0];
  if (!range) return null;
  const from = minutesOf(range.open);
  const to = minutesOf(range.close);
  return { from, to: to > from ? to : 24 * 60 };
}

function tapsIn(venue: SampleVenue, { now, today }: Calendar): TapRow[] {
  const rhythm = RHYTHM[venue.key] ?? ELSEWHERE;
  const spread = rhythm.hours.flatMap(([hour, weight]) => Array.from({ length: weight }, () => hour));
  const cell = fogCell(venue.lat, venue.lng);
  const rows: TapRow[] = [];
  const last = new Map<string, number>();
  const visits = new Map<string, number>();
  const fresh: string[] = [];
  for (let back = DAYS - 1; back >= 0; back--) {
    const date = addDays(today, -back);
    const open = openDay(venue, date);
    if (!open || back > (OPENED[venue.key] ?? DAYS)) continue;
    const next = draw(`${venue.key} ${date}`);
    const usual = rhythm.week[weekdayOf(date) - 1] ?? 0;
    // Slowly more people know about it, and no two weeks are alike.
    const guests = Math.round(usual * (1 - back / 150) * (0.75 + next() * 0.5));
    for (let n = 0; n < guests; n++) {
      const minute = Math.min(open.to - 10, Math.max(open.from + 5, pick(spread, next()) * 60 + Math.floor(next() * 60)));
      const at = instant(date, timeOf(minute)) + Math.floor(next() * 60) * 1_000;
      const kind = next();
      const who = next();
      // Some for the first time, some of them come back, the rest are regulars.
      let person = `g-${Math.floor(who * REGULARS)}`;
      if (kind < 0.36) person = `g-${venue.key}-${date}-${n}`;
      else if (kind < 0.52 && fresh.length > 0) person = pick(fresh.slice(-40), who);
      const before = last.get(person);
      if (at > now || (before !== undefined && Math.abs(at - before) < TAP.againAfterHours * HOUR)) continue;
      const isNew = person.length > 5 && before === undefined;
      const visitNo = isNew ? 1 : (visits.get(person) ?? 3 + (Math.floor(who * 97) % 6)) + 1;
      if (isNew) fresh.push(person);
      last.set(person, at);
      visits.set(person, visitNo);
      const parts: TapRow['parts'] = [{ reason: 'visit', points: POINTS.visit }];
      if (isNew) parts.push({ reason: 'first_visit', points: POINTS.firstVisit });
      rows.push({
        id: `t-${venue.key}-${date}-${n}`, demo: true, personId: person, venueId: venueId(venue.key), at: iso(at), test: false, earned: parts.reduce((sum, { points }) => sum + points, 0),
        parts, visitNo, cell, cellIsNew: isNew, levelUp: false,
      });
    }
  }
  return rows;
}

/** More people look at a card than come in: from three to six for every tap of the day. */
function viewsOf(taps: readonly TapRow[]): ViewRow[] {
  const days = new Map<string, ViewRow>();
  for (const tap of taps) {
    const date = workDayOf(ms(tap.at));
    const id = `v-${tap.venueId}-${date}`;
    const row = days.get(id) ?? { id, demo: true as const, venueId: tap.venueId, date, count: 0 };
    days.set(id, { ...row, count: row.count + 3 + Math.floor(draw(tap.id)() * 4) });
  }
  return [...days.values()];
}

/* ─── coupons ─── */

/** Coupons that are over: without them the first weeks would have no results. */
function oldOffers({ now, today }: Calendar): OfferRow[] {
  const base = { demo: true as const, venueId: venueId('zorzyk'), photo: null, perGuest: 1, validFrom: null, window: null, published: true, paused: false, removedAt: null };
  return [{
    ...base, id: 'o-zorzyk-chlebek', title: l('Kromka chlebka bananowego', 'A slice of banana bread', 'Una fetta di banana bread'),
    terms: l('Do każdej kawy.', 'With any coffee.', 'Con qualsiasi caffè.'), reward: { type: 'gift' }, cost: 250, stock: 60,
    createdAt: iso(now - DAYS * DAY), validTo: iso(instant(addDays(today, -23), '23:59')),
  }];
}

function claimsOn(offers: readonly OfferRow[], taps: readonly TapRow[], usedBy: Id, now: number): ClaimRow[] {
  const rows: ClaimRow[] = [];
  for (const offer of offers) {
    const had = new Set<string>();
    const most = offer.stock === null ? 40 : Math.floor(offer.stock * 0.6);
    let taken = 0;
    for (const tap of taps) {
      const at = ms(tap.at) + 6 * MINUTE;
      if (taken >= most || tap.personId === null || tap.visitNo < 4 || had.has(tap.personId)) continue;
      if (at < ms(offer.createdAt) || at + COUPON_LIFE > now || (offer.validTo !== null && at > ms(offer.validTo))) continue;
      const next = draw(`${offer.id} ${tap.id}`);
      if (next() > 0.3) continue;
      had.add(tap.personId);
      taken += 1;
      const used = next() < 0.82;
      // Some of them came out of the scratch card, without points.
      const daily = offer.daily && draw(`daily ${offer.id} ${tap.id}`)() < 0.35 ? dateOf(at) : null;
      rows.push({
        id: `c-${offer.id}-${tap.id}`, demo: true, personId: tap.personId, offerId: offer.id, venueId: offer.venueId, title: offer.title, terms: offer.terms, reward: offer.reward, cost: daily ? 0 : offer.cost, ...(daily && { daily }),
        token: `sample-${offer.id}-${tap.id}`, code: '', status: used ? 'used' : 'expired', createdAt: iso(at), expiresAt: iso(at + COUPON_LIFE), extended: false,
        usedAt: used ? iso(at + Math.ceil(next() * 6) * MINUTE) : null, usedBy: used ? usedBy : null,
      });
    }
  }
  return rows;
}
const COUPON_LIFE = COUPON.minutes * MINUTE;

/* ─── bookings ─── */

/** People of `people.ts` who book in the app. */
const BOOKERS = [
  ['hortek', 'Hortensjusz Wąs'], ['bronka', 'Bronka Kapsel'], ['zenobia', 'Zenobia Pędzel'], ['lucjan', 'Lucjan Precel'], ['tytus', 'Tytus Parasol'], ['eulalia', 'Eulalia Guzik'],
] as const;
/** People who called: the team wrote them down. */
const CALLERS = ['Pani Klementyna', 'Pan Bonifacy', 'Rodzina Klocków', 'Pani od fortepianu', 'Pan z jamnikiem'] as const;
/** Nobody can have a number that starts with 000. */
const phoneOf = (n: number): string => `+48 000 000 ${String(100 + n)}`;
const BOOKED: Record<Weekday, readonly HHmm[]> = {
  1: ['09:00', '12:00', '15:30'], 2: ['10:00', '13:00', '16:00'], 3: ['09:30', '12:30', '14:00', '16:00'], 4: ['09:00', '11:30', '14:00', '16:30'],
  5: ['09:00', '12:00', '15:00', '17:00', '18:30'], 6: ['09:30', '10:30', '12:00', '14:30', '16:30', '18:00'], 7: ['09:30', '10:30', '12:30', '14:00', '15:30'],
};

function bookingsIn(venue: SampleVenue, { now, today }: Calendar): BookingRow[] {
  const stay = BOOKING.settings.stayMin * MINUTE;
  const row = (id: string, date: DateKey, time: HHmm, more: Partial<BookingRow>): BookingRow => {
    const start = instant(date, time);
    const created = iso(Math.min(start - 26 * HOUR, now - 5 * HOUR));
    // The contact and the notes are erased after a month, here too.
    const old = start + stay < now - BOOKING.keepContactDays * DAY;
    const full: BookingRow = {
      id, demo: true, venueId: venueId(venue.key), personId: null, source: 'app', status: 'confirmed', date, time, startsAt: iso(start), endsAt: iso(start + stay), party: 2, name: '',
      phone: null, note: null, staffNote: null, reason: null, cancelledBy: null, createdAt: created, changedAt: created, reminded: true, ...more,
    };
    return old ? { ...full, phone: null, note: null, staffNote: null } : full;
  };
  const rows: BookingRow[] = [];
  for (let day = -DAYS + 1; day <= 6; day++) {
    const date = addDays(today, day);
    const next = draw(`bookings ${venue.key} ${date}`);
    BOOKED[weekdayOf(date)].forEach((time, n) => {
      const start = instant(date, time);
      const calls = next() < 0.3;
      const who = next();
      const party = pick([2, 2, 2, 3, 4, 1], next());
      const fate = next();
      // Later days fill up slowly.
      if (day > 1 && fate < 0.2 + day * 0.08) return;
      const [key, name] = pick(BOOKERS, who);
      const past = start + 20 * MINUTE < now;
      const status: BookingRow['status'] = fate < 0.06 ? 'cancelled' : !past ? 'confirmed' : fate > 0.93 ? 'no_show' : 'arrived';
      rows.push(row(`b-${venue.key}-${date}-${n}`, date, time, {
        status, party, cancelledBy: status === 'cancelled' ? 'guest' : null,
        ...(calls ? { source: 'manual', name: pick(CALLERS, who), phone: phoneOf(n) } : { personId: `p-${key}`, name, phone: phoneOf(20 + n) }),
        note: next() < 0.2 ? pick(['Przyjdziemy z wózkiem.', 'Najchętniej przy oknie.', 'Jedna osoba bez glutenu.'], who) : null,
      }));
    });
  }
  // Two bigger parties wait for an answer: today, or on the next open day when today is nearly over.
  const lastTimes = (date: DateKey): [HHmm, HHmm] | null => {
    const open = openDay(venue, date);
    return open ? [timeOf(open.to - 90), timeOf(open.to - 60)] : null;
  };
  let day = today;
  let times = lastTimes(day);
  while (times === null || instant(day, times[0]) < now + HOUR) times = lastTimes((day = addDays(day, 1)));
  const asked = (time: HHmm, before: number) => iso(Math.min(now - before * MINUTE, Math.max(instant(today, time), now - 20 * HOUR)));
  rows.push(
    row(`b-${venue.key}-${day}-prosba-1`, day, times[0], {
      status: 'pending', party: 5, personId: 'p-pelagia', name: 'Pelagia Kompas', phone: phoneOf(41), note: 'Urodziny babci. Możemy przynieść własne świeczki?', createdAt: asked('08:20', 25), changedAt: asked('08:20', 25), reminded: false,
    }),
    row(`b-${venue.key}-${day}-prosba-2`, day, times[1], {
      status: 'pending', party: 6, personId: 'p-gustaw', name: 'Gustaw Rondel', phone: phoneOf(42), createdAt: asked('09:45', 12), changedAt: asked('09:45', 12), reminded: false,
    }),
  );
  return rows;
}

/* ─── together ─── */

export function* bizSeed(calendar: Calendar): Generator<undefined, BaseRows> {
  const { now, today } = calendar;
  const at = (daysAgo: number, time: HHmm) => iso(instant(addDays(today, -daysAgo), time));
  const zorzyk = VENUES.find(({ key }) => key === 'zorzyk');
  if (!zorzyk) throw new Error('no sample venue zorzyk');
  const taps: TapRow[] = [];
  const views: ViewRow[] = [];
  for (const venue of VENUES) {
    if (venue.key === SILENT) continue;
    const here = tapsIn(venue, calendar);
    taps.push(...here);
    views.push(...viewsOf(here));
    yield;
  }
  const own = (key: string) => taps.filter((tap) => tap.venueId === venueId(key));
  const ended = oldOffers(calendar);
  const offerOf = (id: string, venue: string, days: number): OfferRow => {
    const sample = VENUES.flatMap(({ offers }) => offers).find((one) => one.id === id);
    if (!sample) throw new Error(`no sample offer ${id}`);
    return {
      id: `o-${id}`, venueId: venueId(venue), title: sample.title, terms: sample.terms, reward: sample.reward, photo: null, cost: sample.cost, stock: sample.stock ?? null, perGuest: 1, daily: sample.daily ?? null,
      validFrom: null, validTo: null, window: null, published: true, paused: false, createdAt: iso(now - days * DAY), removedAt: null,
    };
  };
  const trialUntil = instant(addDays(today, 18), '12:00');
  return {
    people: [
      samplePerson('wit', 'Wit Filiżanka', at(70, '11:00')), samplePerson('dobrochna', 'Dobrochna Spodek', at(52, '15:00')), samplePerson('klemens', 'Klemens Glinka', at(88, '10:00')),
    ],
    members: [
      sampleMember('wit', venueId('zorzyk'), 'p-wit', 'staff', at(70, '11:10')),
      sampleMember('dobrochna', venueId('zorzyk'), 'p-dobrochna', 'staff', at(52, '15:10')),
      sampleMember('klemens', venueId('ulep'), 'p-klemens', 'owner', at(88, '10:20')),
    ],
    taps, views, offers: ended,
    claims: [
      ...claimsOn([offerOf('zorzyk-kawa', 'zorzyk', 20), offerOf('zorzyk-sernik', 'zorzyk', 21), ...ended], own('zorzyk'), 'p-wit', now),
      ...claimsOn([offerOf('ulep-kubek', 'ulep', 20)], own('ulep'), 'p-klemens', now),
    ],
    bookings: bookingsIn(zorzyk, calendar),
    planSpans: [{
      id: 'ps-zorzyk', demo: true, venueId: venueId('zorzyk'), plan: 'pro', by: 'trial', monthGrosze: 0, from: iso(trialUntil - TRIAL.days * DAY), until: iso(trialUntil), endedAt: null,
    }],
    standOrders: [{
      id: 'so-zorzyk', demo: true, venueId: venueId('zorzyk'), status: 'requested', quantity: 1, design: { color: 'white', caption: 'Zorzyk' }, delivery: 'courier',
      address: { name: 'Zorzyk', street: 'ul. Józefa 98', postCode: '31-056', city: 'Kraków', phone: phoneOf(98) }, itemsGrosze: PRICES.stand.one, shippingGrosze: PRICES.stand.courier,
      paid: false, tracking: null, reason: null, createdAt: at(1, '16:05'), updatedAt: at(1, '16:05'),
    }],
  };
}
