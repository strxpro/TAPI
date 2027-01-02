/** What the editor keeps, and how it becomes what the server takes. */
import { toUtc, toVenueTime } from '../../api';
import type { BizOffer, DateKey, HHmm, Id, L10n, OfferAudience, OfferInput, OfferKeep, OfferReward, Weekday } from '../../api/contract';
import { DAILY, OFFER } from '../../config/business';
import { readMoney, writeMoney } from '../lokal/money';

export interface OfferForm {
  title: L10n;
  terms: L10n;
  type: OfferReward['type'];
  regular: string;
  price: string;
  lowest: string;
  percent: number;
  who: OfferAudience['type'];
  visits: number;
  crew: number;
  keep: OfferKeep;
  cost: number;
  stock: number | null;
  perGuest: number | null;
  /** Days from today, `null` = no end. */
  days: number | null;
  timed: boolean;
  weekdays: Weekday[];
  from: HHmm;
  to: HHmm;
  /** So many a day go into the surprise of the day, `null` = none. */
  daily: number | null;
}
const DAY = 86_400_000;
export const daysTo = (today: DateKey, date: DateKey): number => Math.round((Date.parse(`${date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / DAY);
export const dateIn = (today: DateKey, days: number): DateKey => new Date(Date.parse(`${today}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10);

/** Who finds it under the paint is not asked for a visit, a number or a group: only these two go in. */
export const canSurprise = (form: Pick<OfferForm, 'who'>): boolean => form.who === 'points' || form.who === 'every_tap';

/** What a coupon from before the choice means: a price in points, or a gift for a tap. */
export const audienceOf = (offer: Pick<BizOffer, 'audience' | 'cost'>): OfferAudience => offer.audience ?? { type: offer.cost ? 'points' : 'every_tap' };

export function formOf(offer: BizOffer | null, today: DateKey, zone: string, comma: string): OfferForm {
  const reward = offer?.reward;
  const price = reward?.type === 'price' ? reward : null;
  const audience: OfferAudience = offer ? audienceOf(offer) : { type: 'points' };
  return {
    title: offer?.title ?? { pl: '', en: '', it: '' },
    terms: offer?.terms ?? { pl: '', en: '', it: '' },
    type: reward?.type ?? 'gift',
    regular: writeMoney(price?.regularGrosze, comma),
    price: writeMoney(price?.priceGrosze, comma),
    lowest: writeMoney(price?.lowest30Grosze, comma),
    percent: reward?.type === 'percent' ? reward.percent : 10,
    who: audience.type,
    visits: audience.type === 'visits' ? audience.from : OFFER.suggestedVisits,
    crew: audience.type === 'crew' ? audience.people : OFFER.suggestedCrew,
    keep: offer?.keep ?? 'short',
    cost: offer?.cost || OFFER.suggestedCost,
    stock: offer ? offer.stock : 50,
    perGuest: offer ? offer.perGuest : 1,
    days: offer ? (offer.validTo === null ? null : Math.max(0, daysTo(today, toVenueTime(offer.validTo, zone).date))) : 30,
    timed: Boolean(offer?.window),
    weekdays: offer?.window?.days ?? [1, 2, 3, 4, 5],
    from: offer?.window?.from ?? '12:00',
    to: offer?.window?.to ?? '16:00',
    daily: offer?.daily ?? null,
  };
}

export type Wrong = Partial<Record<'title' | 'regular' | 'price' | 'lowest' | 'weekdays', 'needWord' | 'badPrice' | 'notCheaper'>>;
/** Everything that can be known without the server. */
export function check(form: OfferForm): Wrong {
  const wrong: Wrong = {};
  if (!form.title.pl.trim()) wrong.title = 'needWord';
  if (form.type === 'price') {
    const [regular, price, lowest] = [readMoney(form.regular), readMoney(form.price), readMoney(form.lowest)];
    if (!regular) wrong.regular = 'badPrice';
    if (price === null || price === undefined) wrong.price = 'badPrice';
    else if (regular && price >= regular) wrong.price = 'notCheaper';
    if (!lowest) wrong.lowest = 'badPrice';
  }
  return wrong;
}

export function inputOf(form: OfferForm, old: BizOffer | null, today: DateKey, zone: string): Omit<OfferInput, 'photo'> {
  const reward: OfferReward = form.type === 'gift' ? { type: 'gift' }
    : form.type === 'percent' ? { type: 'percent', percent: form.percent }
      : { type: 'price', regularGrosze: readMoney(form.regular) ?? 0, priceGrosze: readMoney(form.price) ?? 0, lowest30Grosze: readMoney(form.lowest) ?? 0 };
  const kept = old?.validTo && form.days !== null && Math.max(0, daysTo(today, toVenueTime(old.validTo, zone).date)) === form.days && Date.parse(old.validTo) > Date.parse(`${today}T00:00:00Z`);
  return {
    title: form.title,
    terms: form.terms,
    reward,
    cost: form.who === 'points' ? Math.max(OFFER.costStep, form.cost) : 0,
    audience: form.who === 'visits' ? { type: 'visits', from: form.visits } : form.who === 'crew' ? { type: 'crew', people: form.crew } : { type: form.who },
    keep: form.keep,
    daily: canSurprise(form) && form.daily !== null ? Math.min(DAILY.perDay[1], Math.max(DAILY.perDay[0], form.daily)) : null,
    stock: form.stock,
    perGuest: form.perGuest,
    validFrom: old?.validFrom ?? null,
    // An end that was not touched keeps its own minute.
    validTo: form.days === null ? null : kept ? old.validTo : toUtc(dateIn(today, form.days), '23:59', zone),
    window: form.timed && form.weekdays.length ? { days: [...form.weekdays].sort(), from: form.from, to: form.to } : null,
  };
}
export const draftKey = (venueId: Id) => `biz.offer.${venueId}`;
