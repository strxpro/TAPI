/** The day planner: real, open places in an order that can be walked. */
import type { Grosze, HHmm, L10n, LatLng, Mood, Photo, PlanDraft, PlanPlaceRef, PlanRequest, PlanStop } from '../../contract';
import { INTERESTS, MOODS, PLANNER } from '../../../config/business';
import type { InterestId, VenueKind } from '../../contract';
import { Check, plain, type Ctx } from '../context';
import type { Hours } from './hours';
import { hasHours, openThrough } from './hours';
import { DAY, HOUR, MINUTE, addDays, dateOf, daysBetween, instant, isDate, isTime, minutesOf, ms, toLocal } from '../time';
import { distanceM, eventEnd, firstOffer, isVisibleEvent, publicVenues, ratingOf } from './venues';

interface Place {
  ref: PlanPlaceRef;
  key: string;
  /** Two in a row of the same kind are enough. */
  sort: string;
  /** An event and the venue it takes place in are one place. */
  group: string;
  name: L10n;
  note: L10n;
  at: LatLng;
  address: string | null;
  cover: Photo | null;
  cost: Grosze | null;
  moods: readonly Mood[];
  interests: number;
  offer: boolean;
  rating: number;
  stayMin: number | null;
  /** `null` = always open, `unknown` = nobody gave the hours: never planned. */
  hours: Hours | null | 'unknown';
  /** An event happens at its own time. */
  event: { start: number; end: number } | null;
}

const EVENT_MOODS: Record<string, readonly Mood[]> = {
  music: ['culture', 'party', 'romantic'], party: ['party'], food: ['foodie'], art: ['culture', 'calm'], market: ['outdoors', 'foodie'],
  film: ['culture', 'romantic', 'calm'], workshop: ['culture', 'calm'], other: [],
};

export function checkRequest(check: Check, request: PlanRequest, now: number, fromToday: boolean): void {
  const field = (name: string) => `request.${name}`;
  if (!isDate(request?.date)) check.add(field('date'), 'format');
  else {
    const ahead = daysBetween(dateOf(now), request.date);
    if (fromToday && ahead < 0) check.add(field('date'), 'in_past');
    if (ahead > 365) check.add(field('date'), 'too_far_ahead');
  }
  if (!isTime(request?.from)) check.add(field('from'), 'format');
  if (!isTime(request?.to)) check.add(field('to'), 'format');
  if (!Array.isArray(request?.moods) || request.moods.some((mood) => !(mood in MOODS))) check.add(field('moods'), 'unknown');
  check.oneOf(field('pace'), request?.pace, ['slow', 'normal', 'fast']);
  if (request?.budgetGrosze !== null) check.int(field('budgetGrosze'), request?.budgetGrosze, 0, 10_000_000);
  if (typeof request?.seed !== 'number' || !Number.isFinite(request.seed)) check.add(field('seed'), 'format');
  const start = request?.start;
  if (start && ![start.lat, start.lng].every((value) => typeof value === 'number' && Number.isFinite(value))) check.add(field('start'), 'format');
}

/** From when to when, as moments. */
export function dayOf(request: PlanRequest): { start: number; end: number } {
  const next = minutesOf(request.to) <= minutesOf(request.from);
  return { start: instant(request.date, request.from), end: instant(next ? addDays(request.date, 1) : request.date, request.to) };
}

const interestsIn = (ctx: Ctx, test: (id: InterestId) => boolean): number => (ctx.me?.interests ?? []).filter(test).length;

export function allPlaces(ctx: Ctx, day: { start: number; end: number }): Map<string, Place> {
  const places = new Map<string, Place>();
  const add = (place: Omit<Place, 'key'>): void => {
    const key = `${place.ref.type}:${place.ref.id}`;
    places.set(key, { ...place, key });
  };
  for (const venue of publicVenues(ctx)) {
    add({
      ref: { type: 'venue', id: venue.id }, sort: venue.kind, group: venue.id, name: { pl: venue.name, en: venue.name, it: venue.name }, note: venue.tagline,
      at: { lat: venue.lat, lng: venue.lng }, address: venue.address, cover: venue.photos[0] ?? null,
      cost: venue.priceLevel === null ? null : PLANNER.spendGrosze[venue.priceLevel], moods: venue.moods,
      interests: interestsIn(ctx, (id) => (INTERESTS[id].kinds as readonly VenueKind[]).includes(venue.kind)), offer: firstOffer(ctx, venue) !== null,
      rating: ratingOf(ctx, venue.id)?.average ?? 0, stayMin: null, hours: hasHours(venue) ? venue : 'unknown', event: null,
    });
  }
  for (const spot of ctx.db.all('spots')) {
    if (!spot.active) continue;
    add({
      ref: { type: 'spot', id: spot.id }, sort: 'spot', group: spot.id, name: spot.name, note: spot.note, at: { lat: spot.lat, lng: spot.lng }, address: spot.address,
      cover: spot.cover, cost: spot.priceGrosze, moods: spot.moods, interests: interestsIn(ctx, (id) => spot.interests.includes(id)), offer: false, rating: 0,
      stayMin: spot.stayMin, hours: spot.week === null ? null : { week: spot.week, exceptions: [], closedOn: null, timezone: 'Europe/Warsaw' }, event: null,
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
      ref: { type: 'event', id: event.id }, sort: 'event', group: venue?.id ?? event.id, name: event.title, note: { pl: place, en: place, it: place },
      at: { lat: at.lat, lng: at.lng }, address: at.address, cover: event.cover, cost: event.priceGrosze, moods: EVENT_MOODS[event.kind] ?? [],
      interests: interestsIn(ctx, (id) => (INTERESTS[id].events as readonly string[]).includes(event.kind)), offer: false, rating: 0, stayMin: null, hours: null,
      event: { start, end: eventEnd(event) },
    });
  }
  return places;
}

const walkMs = (metres: number): number => ((metres * PLANNER.streetFactor) / PLANNER.walkMPerMin) * MINUTE;
const roundUp = (at: number, minutes: number): number => Math.ceil(at / (minutes * MINUTE)) * minutes * MINUTE;
const clock = (at: number): HHmm => toLocal(at).time;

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
  arrive: number;
  leave: number;
  fromPreviousM: number | null;
  /** Minutes the guest set by hand. */
  chosen?: number;
}

/** When could a person be there, coming from the previous stop? */
function visit(place: Place, from: LatLng | null, free: number, request: PlanRequest, chosen?: number): Point {
  const metres = from ? distanceM(from, place.at) : null;
  const soonest = metres === null ? free : roundUp(free + walkMs(metres), 5);
  if (place.event) {
    const arrive = Math.max(soonest, place.event.start);
    return { place, arrive, leave: Math.max(arrive, Math.min(place.event.end, arrive + 3 * HOUR)), fromPreviousM: metres };
  }
  return { place, arrive: soonest, leave: soonest + (chosen ?? place.stayMin ?? PLANNER.stay[request.pace]) * MINUTE, fromPreviousM: metres, ...(chosen !== undefined && { chosen }) };
}

function works({ place, arrive, leave }: Point): boolean {
  if (place.event) return arrive <= place.event.start + 15 * MINUTE;
  return place.hours === null || (place.hours !== 'unknown' && openThrough(place.hours, arrive, leave));
}

function reasons(place: Place, request: PlanRequest, metres: number | null): PlanStop['why'] {
  const why: PlanStop['why'] = [];
  if (place.event) why.push('event');
  if (place.moods.some((mood) => request.moods.includes(mood))) why.push('mood');
  if (place.interests > 0) why.push('interest');
  if (place.offer) why.push('offer');
  if (metres !== null && metres <= 600) why.push('near');
  if (request.budgetGrosze !== null && place.cost !== null && place.cost <= request.budgetGrosze / PLANNER.stops[request.pace]) why.push('budget');
  return why;
}

function score(place: Place, request: PlanRequest, metres: number | null): number {
  const w = PLANNER.weights;
  return w.mood * Number(place.moods.some((mood) => request.moods.includes(mood))) + w.interest * Math.min(2, place.interests) + w.offer * Number(place.offer)
    + w.event * Number(place.event !== null) + w.rating * place.rating - w.perKm * ((metres ?? 0) / 1000) + 2 * luck(request.seed, place.key);
}

function stopOf(point: Point, request: PlanRequest, warning: PlanStop['warning']): PlanStop {
  const { place } = point;
  return {
    place: { ...place.ref, ...(point.chosen !== undefined && { stayMin: point.chosen }), name: place.name, note: place.note, lat: place.at.lat, lng: place.at.lng, address: place.address, cover: place.cover },
    arrive: clock(point.arrive), leave: clock(point.leave), costGrosze: place.cost, fromPreviousM: point.fromPreviousM,
    why: reasons(place, request, point.fromPreviousM), warning,
  };
}

const draft = (request: PlanRequest, stops: PlanStop[]): PlanDraft => ({
  request, stops,
  costGrosze: stops.reduce((sum, stop) => sum + (stop.costGrosze ?? 0), 0),
  walkM: stops.reduce((sum, stop) => sum + (stop.fromPreviousM ?? 0), 0),
});

export function generate(ctx: Ctx, request: PlanRequest): PlanDraft {
  const day = dayOf(request);
  const places = [...allPlaces(ctx, day).values()];
  const chosen: Point[] = [];
  // For today the plan starts now, not this morning.
  let free = roundUp(Math.max(day.start, ctx.now), 5);
  let from: LatLng | null = request.start;
  let spent = 0;
  while (chosen.length < PLANNER.stops[request.pace]) {
    const [before, last] = [chosen.at(-2), chosen.at(-1)];
    const options = places.flatMap((place) => {
      if (chosen.some((point) => point.place.group === place.group)) return [];
      if (before && last && before.place.sort === place.sort && last.place.sort === place.sort) return [];
      if (request.budgetGrosze !== null && spent + (place.cost ?? 0) > request.budgetGrosze) return [];
      const point = visit(place, from, free, request);
      if (last && (point.fromPreviousM ?? 0) > PLANNER.maxHopM) return [];
      if (point.leave > day.end || !works(point)) return [];
      // An hour on a bench before a concert is not a plan.
      if (point.arrive - free > 60 * MINUTE + walkMs(point.fromPreviousM ?? 0)) return [];
      return [{ point, score: score(place, request, point.fromPreviousM) }];
    });
    options.sort((a, b) => b.score - a.score || (a.point.place.key < b.point.place.key ? -1 : 1));
    const best = options[0]?.point;
    if (!best) break;
    chosen.push(best);
    free = best.leave;
    from = best.place.at;
    spent += best.place.cost ?? 0;
  }
  return draft(request, chosen.map((point) => stopOf(point, request, null)));
}

/** The guest's own order: nothing is thrown out, only marked. */
function follow(ctx: Ctx, request: PlanRequest, refs: readonly PlanPlaceRef[]): { points: Point[]; end: number; places: Map<string, Place> } {
  const day = dayOf(request);
  const places = allPlaces(ctx, day);
  const points: Point[] = [];
  let free = day.start;
  let from: LatLng | null = request.start;
  for (const { type, id, stayMin } of refs) {
    const place = places.get(`${type}:${id}`);
    if (!place) continue;
    const point = visit(place, from, free, request, stayMin);
    points.push(point);
    free = point.leave;
    from = place.at;
  }
  return { points, end: day.end, places };
}

export function fit(ctx: Ctx, request: PlanRequest, refs: readonly PlanPlaceRef[]): PlanDraft {
  const { points, end } = follow(ctx, request, refs);
  return draft(request, points.map((point) => stopOf(point, request, !works(point) ? 'closed' : point.leave > end ? 'late' : null)));
}

export function swaps(ctx: Ctx, request: PlanRequest, refs: readonly PlanPlaceRef[], index: number): PlanStop[] {
  const { points, end, places } = follow(ctx, request, refs);
  const old = points[index];
  if (!old) return [];
  const previous = points[index - 1];
  const next = points[index + 1];
  const day = dayOf(request);
  const others = new Set(points.map((point) => point.place.group));
  const budget = request.budgetGrosze === null ? Infinity : request.budgetGrosze - points.reduce((sum, { place }) => sum + (place === old.place ? 0 : (place.cost ?? 0)), 0);
  return [...places.values()]
    .filter((place) => !others.has(place.group) && (place.cost ?? 0) <= budget)
    .map((place) => visit(place, previous?.place.at ?? request.start, previous?.leave ?? day.start, request))
    .filter((point) => works(point) && point.leave <= end && (!previous || (point.fromPreviousM ?? 0) <= PLANNER.maxHopM) && (!next || distanceM(point.place.at, next.place.at) <= PLANNER.maxHopM))
    .map((point) => ({ point, score: score(point.place, request, point.fromPreviousM) - (next ? PLANNER.weights.perKm * (distanceM(point.place.at, next.place.at) / 1000) : 0) }))
    .sort((a, b) => b.score - a.score || (a.point.place.key < b.point.place.key ? -1 : 1))
    .slice(0, 5)
    .map(({ point }) => stopOf(point, request, null));
}

