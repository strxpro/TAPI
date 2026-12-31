/**
 * The day planner: real, open places in an order that can be walked, for a few hours or for up to sixty days. The same rules
 * live in the database (`0028_plan.sql`); the numbers of both are `PLANNER`.
 */
import type {
  EventKind, Grosze, HHmm, InterestId, L10n, LatLng, Mood, Photo, PlanDay, PlanDraft, PlanPlaceRef, PlanRequest, PlanStop, SpotCheck, SpotKind, VenueKind,
} from '../../contract';
import { CITY, EVENT_KINDS, INTERESTS, MOODS, PLANNER, SPOT_KINDS, VENUE_KINDS } from '../../../config/business';
import { Check, plain, type Ctx } from '../context';
import type { Hours, Span } from './hours';
import { hasHours, openSpans, openThrough } from './hours';
import { DAY, HOUR, MINUTE, addDays, dateOf, daysBetween, instant, isDate, isTime, minutesOf, ms, toLocal, weekdayOf } from '../time';
import { distanceM, eventEnd, firstOffer, isVisibleEvent, publicVenues, ratingOf, takesBookings } from './venues';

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
  /** The biggest party it takes, `null` = it does not say. */
  maxParty: number | null;
  /** An event happens at its own time. */
  event: { start: number; end: number } | null;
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

export function checkRequest(check: Check, request: PlanRequest, now: number, fromToday: boolean): void {
  const field = (name: string) => `request.${name}`;
  const days = request?.days;
  if (days !== undefined) check.int(field('days'), days, 1, PLANNER.maxDays);
  if (!isDate(request?.date)) check.add(field('date'), 'format');
  else {
    const ahead = daysBetween(dateOf(now), request.date);
    // A trip that is under way began in the past.
    if (fromToday && ahead + (Number.isInteger(days) ? Number(days) : 1) - 1 < 0) check.add(field('date'), 'in_past');
    if (ahead > 365) check.add(field('date'), 'too_far_ahead');
  }
  if (!isTime(request?.from)) check.add(field('from'), 'format');
  if (!isTime(request?.to)) check.add(field('to'), 'format');
  for (const key of ['firstFrom', 'lastTo'] as const) {
    // Another hour of arrival makes sense only when the days do not run into the night.
    if (request?.[key] !== undefined && (!isTime(request[key]) || (isTime(request.from) && isTime(request.to) && overnight(request)))) check.add(field(key), 'format');
  }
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
export function cleanRequest({ date, days, from, to, firstFrom, lastTo, who, people, interests, moods, pace, budgetGrosze, start, seed }: PlanRequest): PlanRequest {
  return {
    date, from, to, moods, pace, budgetGrosze, start, seed,
    ...(days !== undefined && { days }), ...(firstFrom !== undefined && { firstFrom }), ...(lastTo !== undefined && { lastTo }),
    ...(who !== undefined && { who }), ...(people !== undefined && { people }), ...(interests !== undefined && { interests: [...new Set(interests)] }),
  };
}

function windowsOf(request: PlanRequest): Window[] {
  const count = lengthOf(request);
  const next = overnight(request);
  return Array.from({ length: count }, (_, day) => {
    const date = addDays(request.date, day);
    const from = (count > 1 && day === 0 && request.firstFrom) || request.from;
    const to = (count > 1 && day === count - 1 && request.lastTo) || request.to;
    return { day, date, from, to, start: instant(date, from), end: instant(next ? addDays(date, 1) : date, to) };
  });
}
/** From when to when, as moments: the first start and the last end. */
export function dayOf(request: PlanRequest): Span {
  const windows = windowsOf(request);
  return { start: windows[0]?.start ?? 0, end: windows.at(-1)?.end ?? 0 };
}

/* ─────────────────────────────────────────────────────────────── the places ── */

export function allPlaces(ctx: Ctx, day: Span, likes: readonly InterestId[] = ctx.me?.interests ?? []): Map<string, Place> {
  const places = new Map<string, Place>();
  const add = (place: Omit<Place, 'key' | 'sort'>): void => {
    const key = `${place.ref.type}:${place.ref.id}`;
    places.set(key, { ...place, key, sort: place.ref.type === 'event' ? 'event' : place.kind });
  };
  const liked = (test: (id: InterestId) => boolean): number => likes.filter(test).length;
  for (const venue of publicVenues(ctx)) {
    add({
      ref: { type: 'venue', id: venue.id }, kind: venue.kind, group: venue.id, name: { pl: venue.name, en: venue.name, it: venue.name }, note: venue.tagline,
      at: { lat: venue.lat, lng: venue.lng }, address: venue.address, district: venue.district, cover: venue.photos[0] ?? null,
      cost: venue.priceLevel === null ? null : PLANNER.spendGrosze[venue.priceLevel], moods: venue.moods,
      interests: liked((id) => includes(INTERESTS[id].kinds, venue.kind)), offer: firstOffer(ctx, venue) !== null,
      rating: ratingOf(ctx, venue.id)?.average ?? 0, stayMin: null, hours: hasHours(venue) ? venue : 'unknown', check: [], link: null,
      maxParty: takesBookings(ctx, venue) ? venue.booking.maxParty : null, event: null,
    });
  }
  for (const spot of ctx.db.all('spots')) {
    if (!spot.active) continue;
    const check = spot.check ?? [];
    add({
      ref: { type: 'spot', id: spot.id }, kind: spot.kind ?? 'landmark', group: spot.id, name: spot.name, note: spot.note, at: { lat: spot.lat, lng: spot.lng },
      address: spot.address, district: spot.district ?? null, cover: spot.cover, cost: check.includes('price') ? null : spot.priceGrosze, moods: spot.moods,
      interests: liked((id) => spot.interests.includes(id)), offer: false, rating: 0, stayMin: spot.stayMin,
      hours: spot.week === null ? null : { week: spot.week, exceptions: [], closedOn: null, timezone: CITY.timezone }, check, link: spot.link ?? null, maxParty: null, event: null,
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
      at: { lat: at.lat, lng: at.lng }, address: at.address, district: venue?.district ?? null, cover: event.cover, cost: event.priceGrosze, moods: EVENT_MOODS[event.kind] ?? [],
      interests: liked((id) => includes(INTERESTS[id].events, event.kind)), offer: false, rating: 0, stayMin: null, hours: null, check: [], link: null, maxParty: null,
      event: { start, end: eventEnd(event) },
    });
  }
  return places;
}

/* ───────────────────────────────────────────────────────── time and distance ── */

const roundUp = (at: number, minutes: number): number => Math.ceil(at / (minutes * MINUTE)) * minutes * MINUTE;
const clock = (at: number): HHmm => toLocal(at).time;
const within = (ranges: readonly (readonly [string, string])[], time: HHmm): boolean =>
  ranges.some(([from, to]) => (from < to ? from <= time && time < to : from <= time || time < to));

/** Always an estimate: a straight line stretched for streets. */
function travel(metres: number): { by: 'walk' | 'ride'; took: number } {
  const way = metres * PLANNER.streetFactor;
  return metres > PLANNER.maxHopM
    ? { by: 'ride', took: (PLANNER.ride.waitMin + way / PLANNER.ride.mPerMin) * MINUTE }
    : { by: 'walk', took: (way / PLANNER.walkMPerMin) * MINUTE };
}

/** 0–1, the same for the same seed and place on every phone. */
function luck(seed: number, key: string): number {
  let h = Math.floor(seed) ^ 0x9e3779b9;
  for (const letter of plain(key)) h = Math.imul(h ^ letter.charCodeAt(0), 0x01000193);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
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
  /** Its place in the list of stops the guest sent. */
  index: number;
  /** Minutes the guest set by hand. */
  chosen?: number;
}

/** When could a person be there, coming from the previous stop? */
function visit(place: Place, from: LatLng | null, free: number, window: Window, request: PlanRequest, index = -1, chosen?: number): Point {
  const metres = from ? distanceM(from, place.at) : null;
  const { by, took } = travel(metres ?? 0);
  const soonest = metres === null ? free : roundUp(free + took, 5);
  const way = { place, day: window.day, fromPreviousM: metres, by, travelMin: metres === null ? null : Math.ceil(took / MINUTE), index };
  // An event of quite another day has no hour here.
  if (place.event && place.event.end > window.start && place.event.start < window.start + DAY) {
    const arrive = Math.max(soonest, place.event.start);
    return { ...way, arrive, leave: Math.max(arrive, Math.min(place.event.end, arrive + 3 * HOUR)) };
  }
  return { ...way, arrive: soonest, leave: soonest + (chosen ?? place.stayMin ?? PLANNER.stay[request.pace]) * MINUTE, ...(chosen !== undefined && { chosen }) };
}

type Open = (place: Place & { hours: Hours }, start: number, end: number) => boolean;
const askHours: Open = (place, start, end) => openThrough(place.hours, start, end);
/** The hours of all the days at once, for whoever asks thousands of times. */
function openIn({ start, end }: Span): Open {
  const known = new Map<string, Span[]>();
  return (place, a, b) => {
    let spans = known.get(place.key);
    if (!spans) {
      const first = addDays(dateOf(start, place.hours.timezone), -1);
      known.set(place.key, (spans = openSpans(place.hours, first, daysBetween(first, dateOf(end, place.hours.timezone)) + 1)));
    }
    return spans.some((span) => span.start <= a && b <= span.end);
  };
}

/** As far as anybody knows. Hours that nobody has confirmed are not a no. */
function works({ place, arrive, leave }: Point, open: Open): boolean {
  if (place.event) return arrive >= place.event.start && arrive <= place.event.start + 15 * MINUTE;
  if (place.hours === null) return true;
  return place.hours !== 'unknown' && open(place as Place & { hours: Hours }, arrive, leave);
}
/** What the planner may propose by itself: not a park at night and not a museum that is probably shut. */
function sensible({ place, arrive, leave }: Point): boolean {
  if (place.ref.type !== 'spot' || place.hours !== null) return true;
  const [a, b] = [toLocal(arrive), toLocal(leave)];
  const unsure = place.check.includes('hours');
  const { from, to } = unsure ? PLANNER.unsure : PLANNER.outdoors;
  return a.date === b.date && a.time >= from && b.time <= to && !(unsure && (PLANNER.unsure.notOn as readonly number[]).includes(weekdayOf(a.date)));
}

/* ────────────────────────────────────────────────────────────────── the choice ── */

const peopleIn = (request: PlanRequest): number => request.people ?? (request.who ? PLANNER.who[request.who].people : 1);
const reach = (request: PlanRequest): number => (request.who ? PLANNER.who[request.who].maxHopM : PLANNER.maxHopM);
const suits = (place: Place, request: PlanRequest): boolean =>
  (place.maxParty === null || peopleIn(request) <= place.maxParty) && !(request.who && includes(PLANNER.who[request.who].avoid, place.kind));
const outOfTown = (place: Place): boolean => distanceM(CITY.center, place.at) > PLANNER.ride.farM;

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

function score({ place, arrive, fromPreviousM, by }: Point, request: PlanRequest, { sorts, ate }: Today): number {
  const w = PLANNER.weights;
  const who = request.who ? PLANNER.who[request.who] : null;
  const good: readonly (readonly [string, string])[] | undefined = PLANNER.goodHours[place.sort];
  const time = clock(arrive);
  const food = includes(PLANNER.meals.kinds, place.sort);
  const hungry = ate === null || arrive - ate >= PLANNER.meals.afterMin * MINUTE;
  const meal = !food ? 0 : !hungry ? -w.full : within(PLANNER.meals.hours, time) ? w.meal : 0;
  const km = (fromPreviousM ?? 0) / 1000;
  return w.mood * Number(place.moods.some((mood) => request.moods.includes(mood))) + w.interest * Math.min(2, place.interests) + w.offer * Number(place.offer)
    + w.event * Number(place.event !== null) + w.rating * place.rating
    + w.who * Number(who !== null && (includes(who.kinds, place.kind) || place.moods.some((mood) => includes(who.moods, mood))))
    + w.hours * Number(!good || within(good, time)) + meal - w.again * sorts.filter((sort) => sort === place.sort).length
    - (by === 'ride' ? w.ride + (w.perKm * km) / 10 : w.perKm * km) + 2 * luck(request.seed, place.key);
}
const best = <T extends { score: number; point: Point }>(a: T, b: T): number => b.score - a.score || (a.point.place.key < b.point.place.key ? -1 : 1);

function stopOf(point: Point, request: PlanRequest, warning: PlanStop['warning']): PlanStop {
  const { place } = point;
  return {
    place: {
      ...place.ref, day: point.day, ...(point.chosen !== undefined && { stayMin: point.chosen }), name: place.name, note: place.note, lat: place.at.lat, lng: place.at.lng,
      address: place.address, cover: place.cover, kind: place.kind, district: place.district, check: [...place.check], link: place.link,
    },
    arrive: clock(point.arrive), leave: clock(point.leave), costGrosze: place.cost, fromPreviousM: point.fromPreviousM, by: point.by, travelMin: point.travelMin,
    why: reasons(place, request, point.fromPreviousM), warning,
  };
}

function draft(request: PlanRequest, stops: PlanStop[], shorts: ReadonlyMap<number, PlanDay['short']> = new Map()): PlanDraft {
  const cost = (list: readonly PlanStop[]) => list.reduce((sum, stop) => sum + (stop.costGrosze ?? 0), 0);
  const walk = (list: readonly PlanStop[]) => list.reduce((sum, stop) => sum + (stop.by === 'ride' ? 0 : (stop.fromPreviousM ?? 0)), 0);
  return {
    request, stops, costGrosze: cost(stops), walkM: walk(stops),
    days: windowsOf(request).map(({ day, date, from, to }) => {
      const mine = stops.filter(({ place }) => (place.day ?? 0) === day);
      return { day, date, from, to, stops: mine.length, costGrosze: cost(mine), walkM: walk(mine), short: shorts.get(day) ?? null };
    }),
  };
}

/**
 * From the earliest hour, always the best of what still fits. `kept` with `only`: that one day anew, around the others.
 */
export function generate(ctx: Ctx, request: PlanRequest, kept: readonly PlanPlaceRef[] = [], only?: number): PlanDraft {
  const windows = windowsOf(request);
  const span = dayOf(request);
  const places = [...allPlaces(ctx, span, request.interests).values()];
  const open = openIn(span);
  const others = only === undefined ? [] : follow(ctx, request, kept.map((ref, index) => ({ ref, index })).filter(({ ref }) => (ref.day ?? 0) !== only)).points;
  const taken = new Set(others.map(({ place }) => place.group));
  // Asked for the day again, the guest did not like what stood there.
  const was = new Set(kept.filter((ref) => (ref.day ?? 0) === only).map(({ type, id }) => `${type}:${id}`));
  const chosen: Point[] = [];
  const shorts = new Map<number, PlanDay['short']>();
  const usual = PLANNER.stops[request.pace];
  const room = (((windows[0]?.end ?? 0) - (windows[0]?.start ?? 0)) / MINUTE - PLANNER.longDay.overMin) / PLANNER.longDay.everyMin;
  const many = Math.min(PLANNER.maxStops, usual + Math.max(0, Math.floor(room)));
  // On a long trip the places have to last for all the days.
  const target = new Set(places.filter((place) => suits(place, request)).map(({ group }) => group)).size >= windows.length * many ? many : usual;
  const todo = windows.filter(({ day }) => only === undefined || day === only);
  let spent = others.reduce((sum, { place }) => sum + (place.cost ?? 0), 0);

  todo.forEach((window, nth) => {
    // For today the plan starts now, not this morning.
    let free = roundUp(Math.max(window.start, ctx.now), 5);
    let from: LatLng | null = window.day === 0 ? request.start : null;
    let rides = 0;
    // Money lasts until the last day.
    let left = request.budgetGrosze === null ? Infinity : (request.budgetGrosze - spent) / (todo.length - nth);
    const today: Point[] = [];
    const trips = windows.length > 1;
    const pick = (money: number, ending: boolean): { point: Point; rides: number } | null => {
      const [before, last] = [today.at(-2), today.at(-1)];
      const taste = todayOf(today);
      const options = places.flatMap((place) => {
        if (taken.has(place.group) || !suits(place, request)) return [];
        if (before && last && before.place.sort === place.sort && last.place.sort === place.sort) return [];
        if ((place.cost ?? 0) > money) return [];
        const point = visit(place, from, free, window, request);
        const near = point.fromPreviousM !== null && point.fromPreviousM <= reach(request);
        // Coming from home, or already in the middle of the day.
        const trip = !near && (last !== undefined || outOfTown(place));
        if (trip && !(trips && rides < PLANNER.ride.perDay && (point.fromPreviousM ?? 0) <= PLANNER.ride.maxM && (point.by === 'ride' || point.fromPreviousM === null))) return [];
        if (point.leave > window.end || !works(point, open) || !sensible(point)) return [];
        const finale = ending && place.event !== null;
        if (point.arrive - free > ((finale ? PLANNER.wait.lastMaxMin : PLANNER.wait.maxMin) + (point.travelMin ?? 0)) * MINUTE) return [];
        return [{ point, rides: Number(trip), score: score(point, request, taste) - (trip && point.by === 'walk' ? PLANNER.weights.ride : 0) - (was.has(place.key) ? 2 * PLANNER.weights.again : 0) + (finale ? PLANNER.weights.last : 0) }];
      });
      return options.sort(best)[0] ?? null;
    };
    while (today.length < target) {
      const found = pick(left, trips && today.length === target - 1) ?? (trips ? pick(left, true) : null);
      if (!found) {
        const time = window.end - free >= PLANNER.stay[request.pace] * MINUTE;
        if (today.length < usual) shorts.set(window.day, left !== Infinity && pick(Infinity, trips) ? 'budget' : time ? 'places' : 'time');
        break;
      }
      const { point } = found;
      today.push(point);
      taken.add(point.place.group);
      rides += found.rides;
      free = point.leave;
      from = point.place.at;
      left -= point.place.cost ?? 0;
      spent += point.place.cost ?? 0;
    }
    chosen.push(...today);
  });
  if (only === undefined) return draft(request, chosen.map((point) => stopOf(point, request, null)), shorts);
  const all = [...others.map((point) => stopOf(point, request, warningOf(point, windows, askHours))), ...chosen.map((point) => stopOf(point, request, null))];
  return draft(request, all.sort((a, b) => (a.place.day ?? 0) - (b.place.day ?? 0)), shorts);
}

/* ──────────────────────────────────────────────── the guest's own order ── */

const warningOf = (point: Point, windows: readonly Window[], open: Open): PlanStop['warning'] =>
  !works(point, open) ? 'closed' : point.leave > (windows[point.day]?.end ?? 0) ? 'late' : null;

/** Nothing is thrown out, only marked. */
function follow(ctx: Ctx, request: PlanRequest, refs: readonly { ref: PlanPlaceRef; index: number }[]): { points: Point[]; windows: Window[]; places: Map<string, Place> } {
  const windows = windowsOf(request);
  const places = allPlaces(ctx, dayOf(request), request.interests);
  const points: Point[] = [];
  for (const { ref: { type, id, stayMin, day = 0 }, index } of refs) {
    const place = places.get(`${type}:${id}`);
    const window = windows[day];
    if (!place || !window) continue;
    const last = points.at(-1)?.day === day ? points.at(-1) : undefined;
    points.push(visit(place, last ? last.place.at : day === 0 ? request.start : null, last?.leave ?? window.start, window, request, index, place.event ? undefined : stayMin));
  }
  return { points, windows, places };
}
const numbered = (refs: readonly PlanPlaceRef[]): { ref: PlanPlaceRef; index: number }[] => refs.map((ref, index) => ({ ref, index }));

export function fit(ctx: Ctx, request: PlanRequest, refs: readonly PlanPlaceRef[]): PlanDraft {
  const { points, windows } = follow(ctx, request, numbered(refs));
  return draft(request, points.map((point) => stopOf(point, request, warningOf(point, windows, askHours))));
}

/** Everything that could stand between two stops of a day, with how good it is there. */
function between(ctx: Ctx, request: PlanRequest, refs: readonly PlanPlaceRef[], day: number, index: number, instead: boolean): { found: { point: Point; score: number; near: boolean }[]; end: number; budget: number } {
  const { points, windows, places } = follow(ctx, request, numbered(refs));
  const window = windows[day];
  if (!window) return { found: [], end: 0, budget: 0 };
  const rest = instead ? points.filter((point) => point.index !== index) : points;
  const mine = rest.filter((point) => point.day === day);
  const previous = mine.findLast((point) => point.index < index);
  const next = mine.find((point) => point.index >= index);
  const taken = new Set(points.map(({ place }) => place.group));
  const trips = lengthOf(request) > 1;
  const far = trips ? PLANNER.ride.maxM : reach(request);
  const taste = { ...todayOf(mine), ate: todayOf(mine.filter((point) => point.index < index)).ate };
  const found = [...places.values()].filter(({ group }) => !taken.has(group)).map((place) => {
    const point = visit(place, previous?.place.at ?? (day === 0 ? request.start : null), previous?.leave ?? window.start, window, request);
    const hop = point.fromPreviousM;
    const on = next ? distanceM(place.at, next.place.at) : 0;
    return {
      point, near: (previous ? (hop ?? 0) <= far : trips || !outOfTown(place) || (hop !== null && hop <= far)) && on <= far,
      score: score(point, request, taste) - (on > PLANNER.maxHopM ? PLANNER.weights.ride : (PLANNER.weights.perKm * on) / 1000),
    };
  });
  const budget = request.budgetGrosze === null ? Infinity : request.budgetGrosze - rest.reduce((sum, { place }) => sum + (place.cost ?? 0), 0);
  return { found: found.sort(best), end: window.end, budget };
}

export function swaps(ctx: Ctx, request: PlanRequest, refs: readonly PlanPlaceRef[], index: number): PlanStop[] {
  const old = refs[index];
  if (!old) return [];
  const { found, end, budget } = between(ctx, request, refs, old.day ?? 0, index, true);
  return found
    .filter(({ point, near }) => near && suits(point.place, request) && (point.place.cost ?? 0) <= budget && point.leave <= end && works(point, askHours) && sensible(point))
    .slice(0, 5)
    .map(({ point }) => stopOf(point, request, null));
}

const KINDS: Record<PlanPlaceRef['type'], Record<string, L10n>> = { venue: VENUE_KINDS, spot: SPOT_KINDS, event: EVENT_KINDS };
export function options(ctx: Ctx, request: PlanRequest, refs: readonly PlanPlaceRef[], day: number, index: number | undefined, q: string, types: readonly PlanPlaceRef['type'][] | undefined): PlanStop[] {
  const at = index ?? refs.filter((ref) => (ref.day ?? 0) <= day).length;
  const { found, end, budget } = between(ctx, request, refs, day, at, false);
  const words = plain(q).split(/\s+/).filter(Boolean);
  const list = found.filter(({ point: { place } }) => !types || types.includes(place.ref.type));
  if (!words.length) {
    return list
      .filter(({ point, near }) => near && suits(point.place, request) && (point.place.cost ?? 0) <= budget && point.leave <= end && works(point, askHours) && sensible(point))
      .slice(0, PLANNER.options)
      .map(({ point }) => stopOf(point, request, null));
  }
  const named = list.filter(({ point: { place } }) => {
    // An event of another day cannot be moved to this one.
    if (place.event && !(place.event.end > (end - DAY) && place.event.start < end)) return false;
    const kind = KINDS[place.ref.type][place.kind];
    const text = plain([...Object.values(place.name), ...Object.values(kind ?? {}), place.district ?? ''].join(' '));
    return words.every((word) => text.includes(word));
  }).map(({ point }) => ({ point, warning: !works(point, askHours) ? ('closed' as const) : point.leave > end ? ('late' as const) : null }));
  return [...named.filter(({ warning }) => !warning), ...named.filter(({ warning }) => warning)].slice(0, PLANNER.options).map(({ point, warning }) => stopOf(point, request, warning));
}
