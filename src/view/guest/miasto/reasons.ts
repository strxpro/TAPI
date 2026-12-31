/** Why a place is recommended. Nothing without a reason, and the reason is always a fact from the data. Pure, so it can be checked. */
import type { EventCard, InterestId, Offer, VenueCard } from '../../api/contract';
import { INTERESTS } from '../../config/business';

export type Reason =
  | { why: 'coupon'; offer: Offer }
  | { why: 'offer'; points: number }
  | { why: 'followed' | 'saved' | 'new' | 'popular' | 'always' }
  | { why: 'kind'; interest: InterestId }
  | { why: 'event'; event: EventCard }
  | { why: 'visits'; count: number }
  | { why: 'near'; metres: number }
  | { why: 'rated'; average: number }
  | { why: 'till'; at: string };
export interface Pick { venue: VenueCard; reason: Reason }

/** Close enough to go there because of that. */
const NEAR_M = 700;
const GOOD = 4.5;
/** Fewer opinions than this say little. */
const ENOUGH = 3;

/** The strongest reason first: what is mine, then what I like, then what is simply true about the place. */
function reasonsFor(venue: VenueCard, { offers, interests, events, today }: Facts): Reason[] {
  const all: Reason[] = [];
  const free = offers.find((offer) => offer.venue.id === venue.id && offer.my.canClaim);
  if (free) all.push({ why: 'coupon', offer: free });
  if (venue.followed) all.push({ why: 'followed' });
  if (venue.saved) all.push({ why: 'saved' });
  const interest = interests.find((id) => INTERESTS[id].kinds.includes(venue.kind));
  if (interest) all.push({ why: 'kind', interest });
  const event = events.find((one) => one.venue?.id === venue.id && today(one));
  if (event) all.push({ why: 'event', event });
  if (venue.visits > 1) all.push({ why: 'visits', count: venue.visits });
  if (venue.distanceM !== null && venue.distanceM <= NEAR_M) all.push({ why: 'near', metres: venue.distanceM });
  if (venue.isNew) all.push({ why: 'new' });
  if (venue.popular) all.push({ why: 'popular' });
  if (venue.rating && venue.rating.average >= GOOD && venue.rating.count >= ENOUGH) all.push({ why: 'rated', average: venue.rating.average });
  if (venue.offer) all.push({ why: 'offer', points: venue.offer.cost });
  if (venue.open.open) all.push(venue.open.closesAt ? { why: 'till', at: venue.open.closesAt } : { why: 'always' });
  return all;
}
const WEIGHT: Record<Reason['why'], number> = { coupon: 11, followed: 9, saved: 8, kind: 7, event: 6, visits: 5, near: 5, new: 4, popular: 4, rated: 3, offer: 2, always: 1, till: 0 };

export interface Facts {
  offers: readonly Offer[];
  interests: readonly InterestId[];
  events: readonly EventCard[];
  today(event: EventCard): boolean;
}

/**
 * The most fitting open places, each with a reason that the ones before it do not give when it has another one: five times
 * „ocena 4,8” says nothing. A paid place is not a recommendation, so it is never here.
 */
export function pickOut(venues: readonly VenueCard[], facts: Facts, most: number): Pick[] {
  const all = venues.filter((venue) => venue.open.open && !venue.sponsored && !venue.mine && !venue.alcohol).map((venue) => ({ venue, reasons: reasonsFor(venue, facts) })).filter(({ reasons }) => reasons.length > 0);
  const said = new Map<Reason['why'], number>();
  const picked: Pick[] = [];
  while (picked.length < most && all.length) {
    let best = { i: 0, reason: all[0]!.reasons[0]!, value: -Infinity };
    all.forEach(({ reasons }, i) => reasons.forEach((reason) => {
      const value = WEIGHT[reason.why] - 4 * (said.get(reason.why) ?? 0) + (reasons.length - 1) * 0.2 - i * 0.01;
      if (value > best.value) best = { i, reason, value };
    }));
    const [one] = all.splice(best.i, 1);
    picked.push({ venue: one!.venue, reason: best.reason });
    said.set(best.reason.why, (said.get(best.reason.why) ?? 0) + 1);
  }
  return picked;
}
