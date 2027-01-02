/**
 * The day planner: real, open places in an order that can be walked, for a few hours or for up to sixty days. The same rules
 * live in the database (`private.plan_…`, last in `0064_plan_na_kilka_dni.sql`); the numbers of both are `PLANNER`.
 */
import type {
  Currency, EventKind, Grosze, HHmm, InterestId, L10n, LatLng, Mood, Photo, PlanDay, PlanDraft, PlanPlaceRef, PlanRequest, PlanStop, SpotCheck, SpotKind, VenueKind,
} from '../../contract';
import { CITY, COUNTRIES, EVENT_KINDS, INTERESTS, MOODS, PLANNER, SPOT_KINDS, VENUE_KINDS } from '../../../config/business';
import { Check, plain, type Ctx } from '../context';
import type { VenueRow } from '../schema';
import type { Hours, Span } from './hours';
import { hasHours, openSpans, openThrough, unsureOn } from './hours';
import { DAY, HOUR, MINUTE, addDays, dateOf, daysBetween, instant, isDate, isTime, minutesOf, ms, toLocal, weekdayOf } from '../time';
import { currencyIn, FIRST_TOWN } from '../../towns/first';
import { checkTown, townById, townHere } from '../towns';
import { distanceM, eventEnd, firstOffer, isListed, isVisibleEvent, marksOf, publicVenues, ratingOf, takesBookings, zoneOf } from './venues';

interface Place {
  ref: PlanPlaceRef;
  key: string;
  kind: VenueKind | EventKind | SpotKind;
  /** Two in a row of the same kind are enough. */
  sort: string;
  /** An event and the venue it takes place in are one place. */
  group: string;
  name: L10n;
  note: L10n;
  at: LatLng;
  address: string | null;
  district: string | null;
  zone: string;
  cover: Photo | null;
  cost: Grosze | null;
  moods: readonly Mood[];
  interests: number;
  offer: boolean;
  rating: number;
  stayMin: number | null;
  /** `null` = always open, `unknown` = the venue gave no hours: never planned. */
  hours: Hours | null | 'unknown';
  check: readonly SpotCheck[];
  link: string | null;
  /** Lives from selling alcohol: a person may add it, we never pick it. */
  alcohol?: boolean;
  /** The biggest party it takes, `null` = it does not say. */
  maxParty: number | null;
  /** An event happens at its own time. */
  event: { start: number; end: number } | null;
  /** Invented for the demo. */
  sample: boolean;
  /** Invented, in a town where we know real places: it waits behind them. */
  behind: boolean;
}
/** One day of a plan. */
interface Window {
  day: number;
  date: string;
  from: HHmm;
  to: HHmm;
  start: number;
  end: number;
}

const EVENT_MOODS: Record<string, readonly Mood[]> = {
  music: ['culture', 'party', 'romantic'], party: ['party'], food: ['foodie'], art: ['culture', 'calm'], market: ['outdoors', 'foodie'],
  film: ['culture', 'romantic', 'calm'], workshop: ['culture', 'calm'], other: [],
};
const includes = (list: readonly string[], one: string): boolean => list.includes(one);

/* ──────────────────────────────────────────────────────────── the question ── */

export const lengthOf = (request: Pick<PlanRequest, 'days'>): number => request.days ?? 1;
const overnight = (request: PlanRequest): boolean => minutesOf(request.to) <= minutesOf(request.from);

/** Where the plan is laid: a plan without a town is one for Kraków. */
function groundOf({ town: id }: Pick<PlanRequest, 'town'>): { center: LatLng; zone: string; currency: Currency; reaches: (at: LatLng) => boolean } {
  const town = (id && townById(id)) || FIRST_TOWN;
  const center = town.id === FIRST_TOWN.id ? CITY.center : { lat: town.lat, lng: town.lng };
  // As far as a trip may go, so a plan in Bologna knows nothing of Kraków.
  return { center, zone: town.timezone, currency: currencyIn(town), reaches: (at) => distanceM(center, at) <= PLANNER.ride.maxM };
}

export function checkRequest(check: Check, request: PlanRequest, now: number, fromToday: boolean): void {
  const field = (name: string) => `request.${name}`;
  const town = checkTown(check, request?.town, field('town'));
  const days = request?.days;
  if (days !== undefined) check.int(field('days'), days, 1, PLANNER.maxDays);
  if (!isDate(request?.date)) check.add(field('date'), 'format');
  else {
    const ahead = daysBetween(dateOf(now, town?.timezone), request.date);
    // A trip that is under way began in the past.
    if (fromToday && ahead + (Number.isInteger(days) ? Number(days) : 1) - 1 < 0) check.add(field('date'), 'in_past');
    if (ahead > 365) check.add(field('date'), 'too_far_ahead');
  }
  if (!isTime(request?.from)) check.add(field('from'), 'format');
  if (!isTime(request?.to)) check.add(field('to'), 'format');
  const { firstFrom, lastTo } = request ?? {};
  // When the days run into the night, an arrival in the small hours could mean two different nights.
  if (firstFrom !== undefined && (!isTime(firstFrom) || (isTime(request.from) && isTime(request.to) && overnight(request) && firstFrom <= request.to))) check.add(field('firstFrom'), 'format');
  if (lastTo !== undefined && !isTime(lastTo)) check.add(field('lastTo'), 'format');
  if (!Array.isArray(request?.moods) || request.moods.some((mood) => !(mood in MOODS))) check.add(field('moods'), 'unknown');
  if (request?.interests !== undefined && (!Array.isArray(request.interests) || request.interests.some((one) => !(one in INTERESTS)))) check.add(field('interests'), 'unknown');
  if (request?.who !== undefined) check.oneOf(field('who'), request.who, Object.keys(PLANNER.who));
  if (request?.people !== undefined) check.int(field('people'), request.people, 1, PLANNER.maxPeople);
  check.oneOf(field('pace'), request?.pace, ['slow', 'normal', 'fast']);
  if (request?.budgetGrosze !== null) check.int(field('budgetGrosze'), request?.budgetGrosze, 0, 10_000_000);
  if (typeof request?.seed !== 'number' || !Number.isFinite(request.seed)) check.add(field('seed'), 'format');
  const start = request?.start;
  if (start && ![start.lat, start.lng].every((value) => typeof value === 'number' && Number.isFinite(value))) check.add(field('start'), 'format');
}

/** Only the fields of the contract, so nothing else is answered or kept. */
export function cleanRequest({ town, date, days, from, to, firstFrom, lastTo, who, people, interests, moods, pace, budgetGrosze, start, seed }: PlanRequest): PlanRequest {
  return {
    date, from, to, moods, pace, budgetGrosze, seed,
    // Planned from another town: the way there is not a part of the day.
    start: start && groundOf({ town }).reaches(start) ? start : null, ...(town && { town }),
    ...(days !== undefined && { days }), ...(firstFrom !== undefined && { firstFrom }), ...(lastTo !== undefined && { lastTo }),
    ...(who !== undefined && { who }), ...(people !== undefined && { people }), ...(interests !== undefined && { interests: [...new Set(interests)] }),
  };
}

function windowsOf(request: PlanRequest): Window[] {
  const count = lengthOf(request);
  const next = overnight(request);
  const { zone } = groundOf(request);
  return Array.from({ length: count }, (_, day) => {
    const date = addDays(request.date, day);
    const from = (count > 1 && day === 0 && request.firstFrom) || request.from;
    const to = (count > 1 && day === count - 1 && request.lastTo) || request.to;
    // The last day of the nights may end the same day (13:00) or after midnight as well (00:30).
    return { day, date, from, to, start: instant(date, from, zone), end: instant(next && to <= request.to ? addDays(date, 1) : date, to, zone) };
  });
}
/** From when to when, as moments: the first start and the last end. */
export function dayOf(request: PlanRequest): Span {
  const windows = windowsOf(request);
  return { start: windows[0]?.start ?? 0, end: windows.at(-1)?.end ?? 0 };
}

/* ─────────────────────────────────────────────────────────────── the places ── */

/** A museum or a cinema has no price level, but its list begins with the usual ticket. */
const ticketOf = (ctx: Ctx, { id, kind }: VenueRow): Grosze | null =>
  (kind === 'culture' ? ctx.db.get('menus', id)?.sections.flatMap(({ items }) => items).find((item) => item.available && item.priceGrosze !== null)?.priceGrosze : null) ?? null;

export function allPlaces(ctx: Ctx, request: PlanRequest, likes: readonly InterestId[] = ctx.me?.interests ?? []): Map<string, Place> {
  const day = dayOf(request);
  const { reaches } = groundOf(request);
  const places = new Map<string, Place>();
  const add = (place: Omit<Place, 'key' | 'sort'>): void => {
    if (!reaches(place.at)) return;
    const key = `${place.ref.type}:${place.ref.id}`;
    places.set(key, { ...place, key, sort: place.ref.type === 'event' ? 'event' : place.kind });
  };
  const liked = (test: (id: InterestId) => boolean): number => likes.filter(test).length;
  const venues = publicVenues(ctx);
  const real = venues.some((venue) => isListed(venue) && reaches(venue));
  // A museum can be both on the list of venues and among the sights: one place, once in a plan.
  const twins = new Map(venues.filter(reaches).sort((a, b) => (a.id < b.id ? 1 : -1)).map(({ name, id }) => [name, id]));
  for (const venue of venues) {
    const { sample } = marksOf(venue);
    add({
      ref: { type: 'venue', id: venue.id }, alcohol: venue.alcohol === true, kind: venue.kind, group: venue.id, name: { pl: venue.name, en: venue.name, it: venue.name }, note: venue.tagline,
      at: { lat: venue.lat, lng: venue.lng }, address: venue.address, district: venue.district, zone: venue.timezone, cover: venue.photos[0] ?? null,
      cost: venue.priceLevel === null ? ticketOf(ctx, venue) : PLANNER.spendIn[currencyIn(venue.town)][venue.priceLevel], moods: venue.moods,
      interests: liked((id) => includes(INTERESTS[id].kinds, venue.kind)), offer: firstOffer(ctx, venue) !== null,
      rating: ratingOf(ctx, venue.id)?.average ?? 0, stayMin: null, hours: hasHours(venue) ? venue : 'unknown', check: [], link: null,
      maxParty: takesBookings(ctx, venue) ? venue.booking.maxParty : null, event: null, sample, behind: sample && real,
    });
  }
  for (const spot of ctx.db.all('spots')) {
    if (!spot.active) continue;
    const check = spot.check ?? [];
    const { timezone: zone } = COUNTRIES[townHere(spot).country];
    add({
      ref: { type: 'spot', id: spot.id }, kind: spot.kind ?? 'landmark', group: twins.get(spot.name.pl) ?? spot.id, name: spot.name, note: spot.note, at: { lat: spot.lat, lng: spot.lng },
      address: spot.address, district: spot.district ?? null, zone, cover: spot.cover, cost: check.includes('price') ? null : spot.priceGrosze, moods: spot.moods,
      interests: liked((id) => spot.interests.includes(id)), offer: false, rating: 0, stayMin: spot.stayMin,
      hours: spot.week === null ? null : { week: spot.week, exceptions: [], closedOn: null, timezone: zone }, check, link: spot.link ?? null, maxParty: null, event: null, sample: false, behind: false,
    });
  }
  for (const event of ctx.db.all('events')) {
    const start = ms(event.startsAt);
    if (event.cancelled || !isVisibleEvent(ctx, event) || start < day.start - DAY || start > day.end + DAY) continue;
    const venue = event.venueId === null ? undefined : ctx.db.get('venues', event.venueId);
    const at = event.place ?? venue;
    if (!at) continue;
    const place = event.place?.name ?? venue?.name ?? '';
    add({
      ref: { type: 'event', id: event.id }, kind: event.kind, group: venue?.id ?? event.id, name: event.title, note: { pl: place, en: place, it: place },
      at: { lat: at.lat, lng: at.lng }, address: at.address, district: venue?.district ?? null, zone: zoneOf(ctx, event), cover: event.cover, cost: event.priceGrosze, moods: EVENT_MOODS[event.kind] ?? [],
      interests: liked((id) => includes(INTERESTS[id].events, event.kind)), offer: false, rating: 0, stayMin: null, hours: null, check: [], link: null, maxParty: null,
      event: { start, end: eventEnd(event) }, sample: venue !== undefined && marksOf(venue).sample, behind: venue !== undefined && marksOf(venue).sample && real,
    });
  }
  return places;
}

/* ───────────────────────────────────────────────────────── time and distance ── */

const roundUp = (at: number, minutes: number): number => Math.ceil(at / (minutes * MINUTE)) * minutes * MINUTE;
const clock = (at: number, { zone }: Place): HHmm => toLocal(at, zone).time;
const within = (ranges: readonly (readonly [string, string])[], time: HHmm): boolean =>
  ranges.some(([from, to]) => (from < to ? from <= time && time < to : from <= time || time < to));

/** Whole minutes, always an estimate: a straight line stretched for streets. */
function travel(metres: number): { by: 'walk' | 'ride'; min: number } {
  const way = metres * PLANNER.streetFactor;
  return metres > PLANNER.maxHopM
    ? { by: 'ride', min: PLANNER.ride.waitMin + Math.ceil(way / PLANNER.ride.mPerMin - 1e-9) }
    : { by: 'walk', min: Math.ceil(way / PLANNER.walkMPerMin - 1e-9) };
}

/** 0–1, the same for the same seed and place on every phone and in the database (`private.plan_luck`). */
function luck(seed: number, key: string): number {
  let h = Math.floor(seed) ^ 0x9e3779b9;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x045d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x045d9f3b);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

interface Point {
  place: Place;
  day: number;
  arrive: number;
  leave: number;
  fromPreviousM: number | null;
  by: 'walk' | 'ride';
  travelMin: number | null;
  /** Until an event begins. */
  idle: number;
  /** Its place in the list of stops the guest sent. */
  index: number;
  /** Minutes the guest set by hand. */
  chosen?: number;
}

/** How many places a day gets. A trip keeps to the pace; one day alone gets more when it is long. */
function targetOf(request: PlanRequest, { start, end }: Span): number {
  const extra = Math.floor(((end - start) / MINUTE - PLANNER.longDay.overMin) / PLANNER.longDay.everyMin);
  return Math.min(PLANNER.maxStops, PLANNER.stops[request.pace] + (lengthOf(request) > 1 ? 0 : Math.max(0, extra)));
}
/**
 * The soonest hour of the `nth` stop out of `count`. A few hours go one after another; a whole day is spread from morning till
 * evening, with free time in between, or it would be over by two o'clock.
 */
function soonestOf(request: PlanRequest, { start, end }: Span, nth: number, count: number): number {
  if (lengthOf(request) === 1 && end - start <= PLANNER.longDay.overMin * MINUTE) return start;
  return Math.floor((start + (nth * (end - start)) / Math.max(count, targetOf(request, { start, end }))) / (5 * MINUTE)) * 5 * MINUTE;
}

/** When could a person be there, coming from the previous stop? Not sooner than `early`, unless something begins. */
function visit(place: Place, from: LatLng | null, free: number, early: number, window: Window, request: PlanRequest, index = -1, chosen?: number): Point {
  const metres = from ? distanceM(from, place.at) : null;
  const { by, min } = travel(metres ?? 0);
  const there = metres === null ? free : roundUp(free + min * MINUTE, 5);
  const soonest = Math.max(there, early);
  const way = { place, day: window.day, fromPreviousM: metres, by, travelMin: metres === null ? null : min, index };
  // An event of quite another day has no hour here.
  if (place.event && place.event.end > window.start && place.event.start < window.start + DAY) {
    const arrive = Math.max(there, place.event.start);
    return { ...way, idle: arrive - soonest, arrive, leave: Math.max(arrive, Math.min(place.event.end, arrive + 3 * HOUR)) };
  }
  return { ...way, idle: 0, arrive: soonest, leave: soonest + (chosen ?? place.stayMin ?? PLANNER.stay[request.pace]) * MINUTE, ...(chosen !== undefined && { chosen }) };
}

type Known = Place & { hours: Hours };
type Open = (place: Known, start: number, end: number) => boolean;
const askHours: Open = (place, start, end) => openThrough(place.hours, start, end);
/** The hours of all the days at once, for whoever asks thousands of times. */
function hoursIn({ start, end }: Span): (place: Known) => readonly Span[] {
  const known = new Map<string, Span[]>();
  return (place) => {
    const first = addDays(dateOf(start, place.hours.timezone), -1);
    const spans = known.get(place.key) ?? openSpans(place.hours, first, daysBetween(first, dateOf(end, place.hours.timezone)) + 1);
    known.set(place.key, spans);
    return spans;
  };
}

/** As far as anybody knows. Hours that nobody has confirmed are not a no. */
function works({ place, arrive, leave }: Point, open: Open): boolean {
  if (place.event) return arrive >= place.event.start && arrive <= place.event.start + 15 * MINUTE;
  if (place.hours === null) return true;
  return place.hours !== 'unknown' && open(place as Known, arrive, leave);
}
/** What the planner may propose by itself: not a park at night and not a museum that is probably shut. */
function sensible({ place, arrive, leave }: Point): boolean {
  if (place.ref.type !== 'spot' || place.hours !== null) return true;
  const [a, b] = [toLocal(arrive, place.zone), toLocal(leave, place.zone)];
  const unsure = place.check.includes('hours');
  const { from, to } = unsure ? PLANNER.unsure : PLANNER.outdoors;
  return a.date === b.date && a.time >= from && b.time <= to && !(unsure && (PLANNER.unsure.notOn as readonly number[]).includes(weekdayOf(a.date)));
}

/* ────────────────────────────────────────────────────────────────── the choice ── */

const peopleIn = (request: PlanRequest): number => request.people ?? (request.who ? PLANNER.who[request.who].people : 1);
const reach = (request: PlanRequest): number => (request.who ? PLANNER.who[request.who].maxHopM : PLANNER.maxHopM);
const suits = (place: Place, request: PlanRequest): boolean =>
  !place.alcohol && (place.maxParty === null || peopleIn(request) <= place.maxParty) && !(request.who && includes(PLANNER.who[request.who].avoid, place.kind));
const outOfTown = (place: Place, request: PlanRequest): boolean => distanceM(groundOf(request).center, place.at) > PLANNER.ride.farM;

/** What the day already holds, for the taste of the next stop. */
interface Today {
  sorts: readonly string[];
  /** The end of the last stop with food. */
  ate: number | null;
}
const todayOf = (points: readonly Point[]): Today => ({
  sorts: points.map(({ place }) => place.sort),
  ate: points.findLast(({ place }) => includes(PLANNER.meals.kinds, place.sort))?.leave ?? null,
});

function reasons(place: Place, request: PlanRequest, metres: number | null): PlanStop['why'] {
  const why: PlanStop['why'] = [];
  if (place.event) why.push('event');
  if (place.moods.some((mood) => request.moods.includes(mood))) why.push('mood');
  if (place.interests > 0) why.push('interest');
  if (place.offer) why.push('offer');
  if (metres !== null && metres <= 600) why.push('near');
  if (request.budgetGrosze !== null && place.cost !== null && place.cost <= request.budgetGrosze / lengthOf(request) / PLANNER.stops[request.pace]) why.push('budget');
  return why;
}

/** What the sum on the knob changes in one day of the plan. All zeros without a limit. */
interface Purse {
  thrift: number;
  treat: number;
  /** Dearer than this eats most of the day’s money at one table. The cheapest price is never too much. */
  much: Grosze;
  /** Kept back for a price nobody knows, never shown. */
  least: Grosze;
  dear: Grosze;
  /** Until then the best table waits, `null` = this day has no evening. */
  dinner: number | null;
}
function purseOf(request: PlanRequest, { date, end }: Pick<Window, 'date' | 'end'>): Purse {
  const { currency, zone } = groundOf(request);
  const [low, usual, high] = PLANNER.purse[currency];
  const { 1: least, 3: dear } = PLANNER.spendIn[currency];
  const day = request.budgetGrosze === null ? usual : request.budgetGrosze / lengthOf(request);
  const part = (share: number): number => Math.min(1, Math.max(0, share));
  const dinner = instant(date, PLANNER.dinner.from, zone);
  return {
    thrift: PLANNER.weights.thrift * part((usual - day) / (usual - low)), treat: PLANNER.weights.treat * part((day - usual) / (high - usual)), much: Math.max(least, day / 2), least, dear,
    dinner: dinner + PLANNER.stay[request.pace] * MINUTE <= end ? dinner : null,
  };
}
const eats = ({ sort }: Place): boolean => includes(PLANNER.meals.kinds, sort);
const dearness = ({ cost }: Place, { least, dear }: Purse): number => Math.min(1, (cost ?? least) / dear);
/** An unknown price is careful money: some is kept back for it, and with nothing left whoever sells is out. */
const billOf = ({ cost, sort }: Place, { least }: Purse): Grosze => cost ?? (includes(PLANNER.browse, sort) ? 0 : least);
const affords = ({ cost, sort }: Place, money: number): boolean => (cost ?? Number(includes(PLANNER.sells, sort))) <= money;

/** More than everything else together: an invented place comes only when no real one fits. */
const BEHIND = 100;
/** What does not depend on the hour or on the way. */
function charm(place: Place, request: PlanRequest, purse: Purse): number {
  const w = PLANNER.weights;
  const worth = place.cost === 0 ? 0 : Math.max(dearness(place, purse), includes(PLANNER.tickets, place.sort) ? 0.75 : 0);
  const who = request.who ? PLANNER.who[request.who] : null;
  return w.mood * Number(place.moods.some((mood) => request.moods.includes(mood))) + w.interest * Math.min(2, place.interests) + w.offer * Number(place.offer)
    + w.event * Number(place.event !== null) + w.rating * place.rating
    + w.who * Number(who !== null && (includes(who.kinds, place.kind) || place.moods.some((mood) => includes(who.moods, mood))))
    + w.luck * luck(request.seed, place.key) - (place.behind ? BEHIND : 0)
    - purse.thrift * (place.cost === null || place.cost > purse.much ? 1 : dearness(place, purse)) + (eats(place) ? 0 : purse.treat * worth);
}
function score({ place, arrive, fromPreviousM, by }: Point, request: PlanRequest, { sorts, ate }: Today, purse: Purse): number {
  const w = PLANNER.weights;
  const good: readonly (readonly [string, string])[] | undefined = PLANNER.goodHours[place.sort];
  const time = clock(arrive, place);
  const food = eats(place);
  const hungry = ate === null || arrive - ate >= PLANNER.meals.afterMin * MINUTE;
  const meal = !food ? 0 : !hungry ? -w.full : within(PLANNER.meals.hours, time) ? w.meal : 0;
  // A big sum eats out, keeps the best table for the evening, and has one dinner. A café is as good as always.
  const waits = purse.dinner !== null && arrive < purse.dinner;
  const eager = hungry && !(purse.dinner !== null && ate !== null && ate >= purse.dinner + PLANNER.stay[request.pace] * MINUTE);
  const table = !includes(PLANNER.dinner.kinds, place.sort) ? 0 : (eager ? 0.5 : 0) + dearness(place, purse) * (waits ? -1 : eager ? 1 : 0);
  const km = (fromPreviousM ?? 0) / 1000;
  return charm(place, request, purse) + purse.treat * table + w.hours * Number(!good || within(good, time)) + meal - w.again * sorts.filter((sort) => sort === place.sort).length
    - (by === 'ride' ? w.ride + (w.perKm * km) / 10 : w.perKm * km);
}
/** Rounded, so the same sum in another order is the same sum. */
const exact = (value: number): number => Math.round(value * 1e6);
const best = <T extends { score: number; point: Point }>(a: T, b: T): number => exact(b.score) - exact(a.score) || (a.point.place.key < b.point.place.key ? -1 : 1);

const isHours = (hours: Place['hours']): hours is Hours => hours !== null && hours !== 'unknown';

function stopOf(point: Point, request: PlanRequest, warning: PlanStop['warning']): PlanStop {
  const { place } = point;
  return {
    place: {
      ...place.ref, day: point.day, ...(point.chosen !== undefined && { stayMin: point.chosen }), name: place.name, note: place.note, lat: place.at.lat, lng: place.at.lng,
      address: place.address, cover: place.cover, kind: place.kind, district: place.district, check: [...place.check], link: place.link,
      ...(place.sample && { sample: true }), ...(isHours(place.hours) && unsureOn(place.hours, dateOf(point.arrive, place.zone)) && { holiday: true }),
    },
    arrive: clock(point.arrive, place), leave: clock(point.leave, place), costGrosze: place.cost, fromPreviousM: point.fromPreviousM, by: point.by, travelMin: point.travelMin,
    why: reasons(place, request, point.fromPreviousM), warning,
  };
}

function draft(request: PlanRequest, stops: PlanStop[], shorts: ReadonlyMap<number, PlanDay['short']> = new Map()): PlanDraft {
  const cost = (list: readonly PlanStop[]) => list.reduce((sum, stop) => sum + (stop.costGrosze ?? 0), 0);
  const walk = (list: readonly PlanStop[]) => list.reduce((sum, stop) => sum + (stop.by === 'ride' ? 0 : (stop.fromPreviousM ?? 0)), 0);
  return {
    request, stops, costGrosze: cost(stops), walkM: walk(stops), currency: groundOf(request).currency,
    days: windowsOf(request).map(({ day, date, from, to }) => {
      const mine = stops.filter(({ place }) => (place.day ?? 0) === day);
      return { day, date, from, to, stops: mine.length, costGrosze: cost(mine), walkM: walk(mine), short: shorts.get(day) ?? null };
    }),
  };
}

/** What is the same for every sum: the days to lay, the places, what stands in the other days and what was there a moment ago. */
interface Table {
  request: PlanRequest;
  todo: Window[];
  places: Place[];
  hours: (place: Known) => readonly Span[];
  others: Point[];
  /** The money the other days have already taken. */
  spent: Grosze;
  was: ReadonlySet<string>;
}
interface Laid {
  points: Point[];
  shorts: ReadonlyMap<number, PlanDay['short']>;
  /** The prices we know, and the same with something kept back for those we do not. */
  cost: Grosze;
  worth: Grosze;
}
/** A day already laid, in which the stop `at` gives way to something dearer. */
interface Swap {
  stops: readonly Place[];
  at: number;
}
const worthOf = (points: readonly Point[], purse: Purse): Grosze => points.reduce((sum, { place }) => sum + billOf(place, purse), 0);

/**
 * More money never gives a cheaper plan: nothing is laid for the asked sum itself, only for the steps below it (`rungs`, for the
 * day and for the whole trip), always the same ones, and the dearest stays (of equal ones the one for the most money). No limit is
 * the highest step. `kept` with `only`: that one day anew, around the others.
 */
export function generate(ctx: Ctx, request: PlanRequest, kept: readonly PlanPlaceRef[] = [], only?: number): PlanDraft {
  const { currency } = groundOf(request);
  const days = lengthOf(request);
  const table = tableOf(ctx, request, kept, only);
  const { others, spent } = table;
  const rungs = PLANNER.rungs[currency];
  const rich = PLANNER.rich[currency];
  const one = only !== undefined || days === 1;
  const every = one ? 1 : Math.ceil(days / PLANNER.stepDays);
  const some = (list: readonly Grosze[]): Grosze[] => list.toReversed().filter((rung, nth) => nth % every === 0 || rung === 0);
  const steps = new Set([...some(rungs).map((rung) => spent + rung), ...(days > 1 ? some(rungs.filter((rung) => rung <= rich)).map((rung) => rung * days) : [])]);
  const most = request.budgetGrosze ?? Infinity;
  const sums = [...steps].filter((sum) => sum >= spent && sum <= most).sort((a, b) => b - a);
  const lay = (sum: Grosze): Laid => (one ? layFed(ctx, table, sum) : layFor(ctx, table, sum));
  const better = (a: Laid, b: Laid): boolean => a.cost > b.cost || (a.cost === b.cost && a.worth > b.worth);
  // A plan never costs more than the sum it is laid for, so what is below the best one need not be laid.
  const dearest = (from: Laid | null, ladder: readonly Grosze[]): Laid | null => {
    let best = from;
    for (const sum of ladder) {
      if (best && best.cost + spent >= sum) break;
      const next = lay(sum);
      if (!best || better(next, best)) best = next;
    }
    return best;
  };
  const top = spent + rich;
  let best = dearest(null, one ? sums.filter((sum) => sum <= top) : sums) ?? lay(most);
  if (one && most >= top) {
    const small = dearest(null, sums.filter((sum) => sum <= spent + PLANNER.purse[currency][0]));
    // A rich day that takes no more than a modest one: one of its stops gives way to something better, when anything fits.
    if (small && best.worth <= small.worth) best = dearer(ctx, table, top, best) ?? best;
    best = dearest(best, sums.filter((sum) => sum > top)) ?? best;
  }
  const windows = windowsOf(request);
  const stops = [...others.map((point) => stopOf(point, request, warningOf(point, windows, askHours))), ...best.points.map((point) => stopOf(point, request, null))];
  // Without a limit nothing is missing for want of money.
  const shorts = new Map([...best.shorts].map(([day, short]) => [day, request.budgetGrosze === null && short === 'budget' ? 'places' as const : short]));
  return draft(request, stops.sort((a, b) => (a.place.day ?? 0) - (b.place.day ?? 0)), shorts);
}

function tableOf(ctx: Ctx, request: PlanRequest, kept: readonly PlanPlaceRef[], only?: number): Table {
  const windows = windowsOf(request);
  const span = dayOf(request);
  const hours = hoursIn(span);
  const others = only === undefined ? [] : follow(ctx, request, numbered(kept).filter(({ ref }) => (ref.day ?? 0) !== only)).points;
  return {
    request, hours, others, todo: windows.filter(({ day }) => only === undefined || day === only), spent: worthOf(others, purseOf(request, windows[0]!)),
    places: [...allPlaces(ctx, request, request.interests).values()].filter((place) => suits(place, request)
      && (place.event ? place.event.start <= span.end : place.hours === null || (place.hours !== 'unknown' && hours(place as Known).length > 0))),
    // Asked for the day again, the guest did not like what stood there.
    was: new Set(kept.filter((ref) => (ref.day ?? 0) === only).map(({ type, id }) => `${type}:${id}`)),
  };
}

/** One day: when something to eat is open and there is money for it, one stop is that. An invented place only when no real one fits. */
function layFed(ctx: Ctx, table: Table, sum: Grosze): Laid {
  const plain = layFor(ctx, table, sum);
  const fed = ({ points }: Laid): boolean => points.some(({ place }) => eats(place));
  if (fed(plain)) return plain;
  for (const real of [true, false]) {
    for (let at = plain.points.length - 1; at >= 0; at--) {
      const other = layFor(ctx, table, sum, { eatAt: at, real });
      if (fed(other)) return other;
    }
  }
  return plain;
}

/** The cheapest stop that can gives way, of equal ones the last: to a real, open place that costs more. Food only to food. */
function dearer(ctx: Ctx, table: Table, sum: Grosze, { points, shorts }: Laid): Laid | null {
  const purse = purseOf(table.request, table.todo[0]!);
  const stops = points.map(({ place }) => place);
  const order = stops.map((_, at) => at).sort((a, b) => billOf(stops[a]!, purse) - billOf(stops[b]!, purse) || b - a);
  for (const at of order) {
    const next = layFor(ctx, table, sum, { swap: { stops, at } });
    if (next.points.length === stops.length) return { ...next, shorts };
  }
  return null;
}

/** From the earliest hour, always the best of what still fits. `eatAt`: that stop is something to eat, when anything fits there. */
function layFor(ctx: Ctx, { request: asked, todo, places, hours, others, spent: before, was }: Table, sum: Grosze, { eatAt, real = false, swap }: { eatAt?: number; real?: boolean; swap?: Swap } = {}): Laid {
  const request = { ...asked, budgetGrosze: sum };
  const open: Open = (place, start, end) => hours(place).some((one) => one.start <= start && end <= one.end);
  const first = purseOf(request, todo[0]!);
  const charms = new Map(places.map((place) => [place.key, exact(charm(place, request, first))]));
  const isAwake = (place: Place, { start, end }: Window): boolean =>
    place.event ? place.event.end > start && place.event.start < end
      : place.hours === null || (place.hours !== 'unknown' && hours(place as Known).some((one) => one.start <= end && start <= one.end));
  const taken = new Set(others.map(({ place }) => place.group));
  const shorts = new Map<number, PlanDay['short']>();
  const trips = lengthOf(request) > 1;
  let spent = before;
  const moneyFor = (days: number): number => Math.max(0, Math.floor((sum - spent) / days));

  /** One day, as far as the money goes. */
  interface Course { window: Window; rest: Span; today: Point[]; free: number; from: LatLng | null; rides: number }
  const fill = (course: Course, money: number): void => {
    const { window, rest, today } = course;
    const purse = purseOf(request, window);
    const target = swap ? swap.stops.length : targetOf(request, rest);
    const whole = targetOf(request, rest);
    let left = money;
    shorts.delete(window.day);
    const all = places.filter((place) => !taken.has(place.group) && isAwake(place, window))
      .sort((a, b) => (charms.get(b.key) ?? 0) - (charms.get(a.key) ?? 0) || (a.key < b.key ? -1 : 1));
    const pool = all.slice(0, PLANNER.pool);
    const pick = (most: number, some: readonly Place[] = pool): { point: Point; rides: number } | null => {
      const { free, from, rides } = course;
      const early = soonestOf(request, rest, today.length, whole);
      const [last, second] = [today.at(-1), today.at(-2)];
      const taste = todayOf(today);
      const options = some.flatMap((place) => {
        if (taken.has(place.group)) return [];
        if (last?.place.sort === place.sort && second?.place.sort === place.sort) return [];
        if (!affords(place, most)) return [];
        const point = visit(place, from, free, early, window, request);
        const near = point.fromPreviousM !== null && point.fromPreviousM <= reach(request);
        // Coming from home, or already in the middle of the day.
        const trip = !near && (last !== undefined || outOfTown(place, request));
        if (trip && !(trips && rides < PLANNER.ride.perDay && (point.fromPreviousM ?? 0) <= PLANNER.ride.maxM && (point.by === 'ride' || point.fromPreviousM === null))) return [];
        if (point.leave > window.end || !works(point, open) || !sensible(point)) return [];
        // An hour on a bench before a concert is not a plan.
        if (point.idle > PLANNER.wait.maxMin * MINUTE) return [];
        return [{ point, rides: Number(trip), score: score(point, request, taste, purse) - (trip && point.by === 'walk' ? PLANNER.weights.ride : 0) - (was.has(place.key) ? 2 * PLANNER.weights.again : 0) }];
      });
      return options.sort(best)[0] ?? null;
    };
    const settled = (nth: number): readonly Place[] | null => {
      if (!swap) return nth === eatAt ? pool.filter((place) => eats(place) && !(real && place.behind)) : null;
      const old = swap.stops[nth]!;
      if (nth !== swap.at) return all.filter(({ key }) => key === old.key);
      return pool.filter((place) => !place.behind && eats(place) === eats(old) && billOf(place, purse) > billOf(old, purse) && (place.cost ?? 0) >= (old.cost ?? 0)
        && !swap.stops.some(({ group }) => group === place.group));
    };
    while (today.length < target) {
      const some = settled(today.length);
      const found = (some && pick(left, some)) || (swap ? null : pick(left));
      if (!found) {
        const time = window.end - Math.max(course.free, soonestOf(request, rest, today.length, whole)) >= PLANNER.stay[request.pace] * MINUTE;
        if (today.length < PLANNER.stops[request.pace]) shorts.set(window.day, pick(Infinity) ? 'budget' : time ? 'places' : 'time');
        break;
      }
      const { point } = found;
      today.push(point);
      taken.add(point.place.group);
      course.rides += found.rides;
      course.free = point.leave;
      course.from = point.place.at;
      left = Math.max(0, left - billOf(point.place, purse));
      spent += billOf(point.place, purse);
    }
  };
  const courses = todo.map((window): Course => {
    // For today the plan starts now, not this morning.
    const rest = { start: roundUp(Math.max(window.start, ctx.now), 5), end: window.end };
    return { window, rest, today: [], free: rest.start, from: window.day === 0 ? request.start : null, rides: 0 };
  });
  // Money lasts until the last day, and what the other days did not need goes to those that ran out of it.
  courses.forEach((course, nth) => fill(course, moneyFor(courses.length - nth)));
  for (const course of courses) if (courses.length > 1 && shorts.get(course.window.day) === 'budget' && moneyFor(1) > 0) fill(course, moneyFor(1));
  const points = courses.flatMap(({ today }) => today);
  return { points, shorts, cost: points.reduce((all, { place }) => all + (place.cost ?? 0), 0), worth: worthOf(points, first) };
}

/* ──────────────────────────────────────────────── the guest's own order ── */

const warningOf = (point: Point, windows: readonly Window[], open: Open): PlanStop['warning'] =>
  !works(point, open) ? 'closed' : point.leave > (windows[point.day]?.end ?? 0) ? 'late' : null;

/** Nothing is thrown out, only marked. `plus`: the day that is about to get one more stop. */
function follow(ctx: Ctx, request: PlanRequest, refs: readonly { ref: PlanPlaceRef; index: number }[], plus?: number): { points: Point[]; windows: Window[]; places: Map<string, Place> } {
  const windows = windowsOf(request);
  const places = allPlaces(ctx, request, request.interests);
  const points: Point[] = [];
  const known = refs.flatMap(({ ref: { type, id, stayMin, day = 0 }, index }) => {
    const [place, window] = [places.get(`${type}:${id}`), windows[day]];
    return place && window ? [{ place, window, stayMin, index }] : [];
  });
  for (const { place, window, stayMin, index } of known) {
    const same = points.filter(({ day }) => day === window.day);
    const last = same.at(-1);
    const count = known.filter((one) => one.window === window).length + Number(plus === window.day);
    points.push(visit(place, last ? last.place.at : window.day === 0 ? request.start : null, last?.leave ?? window.start, soonestOf(request, window, same.length, count), window, request, index, place.event ? undefined : stayMin));
  }
  return { points, windows, places };
}
const numbered = (refs: readonly PlanPlaceRef[]): { ref: PlanPlaceRef; index: number }[] => refs.map((ref, index) => ({ ref, index }));

export function fit(ctx: Ctx, request: PlanRequest, refs: readonly PlanPlaceRef[]): PlanDraft {
  const { points, windows } = follow(ctx, request, numbered(refs));
  return draft(request, points.map((point) => stopOf(point, request, warningOf(point, windows, askHours))));
}

/** Everything that could stand between two stops of a day, with how good it is there. */
function between(ctx: Ctx, request: PlanRequest, refs: readonly PlanPlaceRef[], day: number, index: number, instead: boolean): { found: { point: Point; score: number; near: boolean }[]; window: Span; budget: number } {
  const { points, windows, places } = follow(ctx, request, numbered(refs), instead ? undefined : day);
  const window = windows[day];
  if (!window) return { found: [], window: { start: 0, end: 0 }, budget: 0 };
  const rest = instead ? points.filter((point) => point.index !== index) : points;
  const mine = rest.filter((point) => point.day === day);
  const previous = mine.findLast((point) => point.index < index);
  const next = mine.find((point) => point.index >= index);
  const early = soonestOf(request, window, mine.filter((point) => point.index < index).length, mine.length + 1);
  const taken = new Set(points.map(({ place }) => place.group));
  const trips = lengthOf(request) > 1;
  const far = trips ? PLANNER.ride.maxM : reach(request);
  const purse = purseOf(request, window);
  const taste = { ...todayOf(mine), ate: todayOf(mine.filter((point) => point.index < index)).ate };
  const found = [...places.values()].filter(({ group }) => !taken.has(group)).map((place) => {
    const point = visit(place, previous?.place.at ?? (day === 0 ? request.start : null), previous?.leave ?? window.start, early, window, request);
    const hop = point.fromPreviousM;
    const on = next ? distanceM(place.at, next.place.at) : 0;
    return {
      point, near: (previous ? (hop ?? 0) <= far : trips || !outOfTown(place, request) || (hop !== null && hop <= far)) && on <= far,
      score: score(point, request, taste, purse) - (on > PLANNER.maxHopM ? PLANNER.weights.ride : (PLANNER.weights.perKm * on) / 1000)
        - (hop === null && outOfTown(place, request) ? PLANNER.weights.ride : 0),
    };
  });
  const budget = request.budgetGrosze === null ? Infinity : Math.max(0, request.budgetGrosze - rest.reduce((sum, { place }) => sum + billOf(place, purse), 0));
  return { found: found.sort(best), window, budget };
}

export function swaps(ctx: Ctx, request: PlanRequest, refs: readonly PlanPlaceRef[], index: number): PlanStop[] {
  const old = refs[index];
  if (!old) return [];
  const { found, window: { end }, budget } = between(ctx, request, refs, old.day ?? 0, index, true);
  return found
    .filter(({ point, near }) => near && suits(point.place, request) && affords(point.place, budget) && point.leave <= end && works(point, askHours) && sensible(point))
    .slice(0, 5)
    .map(({ point }) => stopOf(point, request, null));
}

const KINDS: Record<PlanPlaceRef['type'], Record<string, L10n>> = { venue: VENUE_KINDS, spot: SPOT_KINDS, event: EVENT_KINDS };
export function options(ctx: Ctx, request: PlanRequest, refs: readonly PlanPlaceRef[], day: number, index: number | undefined, q: string, types: readonly PlanPlaceRef['type'][] | undefined): PlanStop[] {
  const at = index ?? refs.filter((ref) => (ref.day ?? 0) <= day).length;
  const { found, window: { start, end }, budget } = between(ctx, request, refs, day, at, false);
  const words = plain(q).split(/\s+/).filter(Boolean);
  const list = found.filter(({ point: { place } }) => !types || types.includes(place.ref.type));
  if (!words.length) {
    return list
      .filter(({ point, near }) => near && suits(point.place, request) && affords(point.place, budget) && point.leave <= end && works(point, askHours) && sensible(point))
      .slice(0, PLANNER.options)
      .map(({ point }) => stopOf(point, request, null));
  }
  const named = list.filter(({ point: { place } }) => {
    // An event of another day cannot be moved to this one.
    if (place.event && !(place.event.end > start && place.event.start < end)) return false;
    const kind = KINDS[place.ref.type][place.kind];
    const text = plain([...Object.values(place.name), ...Object.values(kind ?? {}), place.district ?? ''].join(' '));
    return words.every((word) => text.includes(word));
  }).map(({ point }) => ({ point, warning: !works(point, askHours) ? ('closed' as const) : point.leave > end ? ('late' as const) : null }));
  return [...named.filter(({ warning }) => !warning), ...named.filter(({ warning }) => warning)].slice(0, PLANNER.options).map(({ point, warning }) => stopOf(point, request, warning));
}
