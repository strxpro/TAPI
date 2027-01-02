/** The shop without the screen: what kinds of rewards there are, what my points are enough for, what stands in the window today. */
import type { Claim, DateKey, Offer, VenueKind } from '../../api/contract';

export const KINDS = ['coffee', 'sweet', 'food', 'evening', 'culture', 'off', 'more'] as const;
export type Kind = (typeof KINDS)[number];

const OF_PLACE: Record<VenueKind, Kind> = {
  cafe: 'coffee', sweets: 'sweet', restaurant: 'food', bar: 'evening', club: 'evening', culture: 'culture', shop: 'more', beauty: 'more', stay: 'more', other: 'more',
};
/** A discount is found under „Zniżki” too, whoever gives it. */
export const kindsOf = ({ venue, reward }: Pick<Offer, 'venue' | 'reward'>): readonly Kind[] => (reward.type === 'gift' ? [OF_PLACE[venue.kind]] : [OF_PLACE[venue.kind], 'off']);
/** Only the kinds that are in this town, always in the same order. */
export const kindsIn = (offers: readonly Offer[]): Kind[] => KINDS.filter((kind) => offers.some((offer) => kindsOf(offer).includes(kind)));

/** No longer for me, whatever I do: it stays out of „Stać Cię”. */
const NEVER = new Set<Offer['my']['why']>(['first_only', 'visits', 'used', 'sold_out']);
/** My points are enough for it, whatever else stands in the way for now: another open coupon, the hour. Without a price it is for a visit, not for points. */
export const within = ({ cost, left, my }: Pick<Offer, 'cost' | 'left' | 'my'>, balance: number): boolean => cost > 0 && cost <= balance && left !== 0 && !NEVER.has(my.why);

const bare = (text: string): string => text.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/\p{Mn}/gu, '');
/** Every word of the question begins a word of the reward or of the place, in any of the three languages. */
export function finds(offer: Offer, question: string): boolean {
  const asked = bare(question).split(/\s+/).filter(Boolean);
  if (!asked.length) return true;
  const { title, venue } = offer;
  const words = bare([title.pl, title.en, title.it, venue.name].join(' ')).split(/[^\p{L}\p{N}]+/u);
  return asked.every((one) => words.some((word) => word.startsWith(one)));
}

/** The same number for the same day on every phone. */
function dayNumber(day: DateKey): number {
  let hash = 2_166_136_261;
  for (let i = 0; i < day.length; i++) hash = Math.imul(hash ^ day.charCodeAt(i), 16_777_619);
  return hash >>> 0;
}
/**
 * One reward for the window, another one every day. Nobody pays for the place: it is drawn by the date among those that can be taken
 * now, first from the affordable ones, then from the nearest. `shows` = it has a picture good enough to be that big.
 */
export function windowOf(offers: readonly Offer[], balance: number, day: DateKey, shows: (offer: Offer) => boolean): Offer | null {
  const good = offers.filter((offer) => offer.cost > 0 && offer.left !== 0 && !NEVER.has(offer.my.why) && shows(offer));
  const mine = good.filter((offer) => within(offer, balance));
  const near = [...good].sort((a, b) => a.cost - b.cost || (a.id < b.id ? -1 : 1)).slice(0, 5);
  const from = (mine.length ? mine : near).sort((a, b) => (a.id < b.id ? -1 : 1));
  return from.length ? (from[dayNumber(day) % from.length] ?? null) : null;
}

export interface Asked { question: string; kind: Kind | null; mine: boolean }
/** What I already hold first, then what I can have, then the nearest. */
export function shelfOf(offers: readonly Offer[], held: readonly Claim[], balance: number, { question, kind, mine }: Asked): Offer[] {
  const has = new Set(held.map(({ offerId }) => offerId));
  const rank = (offer: Offer): number => (has.has(offer.id) ? 0 : within(offer, balance) ? 1 : offer.left === 0 || NEVER.has(offer.my.why) ? 3 : 2);
  return offers
    .filter((offer) => (!kind || kindsOf(offer).includes(kind)) && finds(offer, question) && (!mine || has.has(offer.id) || within(offer, balance)))
    .map((offer, i) => ({ offer, i, at: rank(offer) }))
    .sort((a, b) => a.at - b.at || a.offer.cost - b.offer.cost || a.i - b.i)
    .map(({ offer }) => offer);
}
