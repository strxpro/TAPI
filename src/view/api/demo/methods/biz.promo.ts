/** What the venue tells its guests: offers, stories and answers to reviews. */
import type { BizOffer, BizStory, OfferAudience, OfferInput, OfferReward, OfferWindow } from '../../contract';
import { DAILY, LIMITS, OFFER, TEXT } from '../../../config/business';
import { Check, forUsers, newId, newest, notAllowed, notFound, overLimit, page, uniq, type Ctx, type Handlers } from '../context';
import type { OfferRow, StoryRow, VenueRow } from '../schema';
import { DAY, HOUR, dateOf, isIso, isTime, iso, ms } from '../time';
import { audienceOf, keepOf } from '../rules/audience';
import { dailyOut } from '../rules/daily';
import { attachFilm } from '../rules/files';
import { notify } from '../rules/notify';
import { needFlag } from '../rules/people';
import { claimsOf, eventEnd, hasMenu, holdsPlace, isLiveStory, leftOf, limitsOf, liveStories, offerStatus, reviewView } from '../rules/venues';
import { activeOffers, newPhoto, refuseAlcohol, storiesNow, venueOf } from './biz.shared';

const offerRow = (ctx: Ctx, venueId: string, id: string): OfferRow => {
  const offer = ctx.db.get('offers', id);
  return offer && offer.venueId === venueId && offer.removedAt === null ? offer : notFound();
};

/** Coupons in guests' hands. Pausing or removing the offer takes none of them away. */
function outOf(ctx: Ctx, offerId: string): BizOffer['out'] {
  const active = ctx.db.by('claims', 'offerId', offerId).filter(({ status }) => status === 'active');
  return active.length ? { count: active.length, lastUntil: active.reduce((last, { expiresAt }) => (expiresAt > last ? expiresAt : last), '') } : null;
}

export function bizOffer(ctx: Ctx, offer: OfferRow): BizOffer {
  const { claimed, used } = claimsOf(ctx, offer.id);
  return {
    id: offer.id, title: offer.title, terms: offer.terms, reward: offer.reward, photo: offer.photo, cost: offer.cost, stock: offer.stock, perGuest: offer.perGuest,
    validFrom: offer.validFrom, validTo: offer.validTo, window: offer.window, audience: audienceOf(offer), keep: keepOf(offer), out: outOf(ctx, offer.id), status: offerStatus(ctx, offer), left: leftOf(ctx, offer), claimed, used, daily: offer.daily ?? null, dailyOut: dailyOut(ctx, offer.id, dateOf(ctx.now)), createdAt: offer.createdAt,
  };
}

function checkReward(check: Check, reward: OfferReward | undefined): OfferReward {
  if (reward?.type === 'percent') return { type: 'percent', percent: check.int('reward.percent', reward.percent, 1, OFFER.maxPercent) };
  if (reward?.type === 'price') {
    const regularGrosze = check.int('reward.regularGrosze', reward.regularGrosze, 1, 10_000_000);
    const priceGrosze = check.int('reward.priceGrosze', reward.priceGrosze, 0, 10_000_000);
    const lowest30Grosze = check.int('reward.lowest30Grosze', reward.lowest30Grosze, 1, 10_000_000);
    if (priceGrosze >= regularGrosze) check.add('reward.priceGrosze', 'too_big');
    if (lowest30Grosze > regularGrosze) check.add('reward.lowest30Grosze', 'too_big');
    return { type: 'price', regularGrosze, priceGrosze, lowest30Grosze };
  }
  check.oneOf('reward.type', reward?.type, ['gift']);
  return { type: 'gift' };
}

function checkWindow(check: Check, window: OfferWindow | null | undefined): OfferWindow | null {
  if (!window) return null;
  const days = Array.isArray(window.days) ? uniq(window.days) : [];
  if (!days.length) check.add('window.days', 'required');
  else if (days.some((day) => ![1, 2, 3, 4, 5, 6, 7].includes(day))) check.add('window.days', 'unknown');
  if (!isTime(window.from)) check.add('window.from', 'format');
  if (!isTime(window.to)) check.add('window.to', 'format');
  return { days: days.sort((a, b) => a - b), from: window.from, to: window.to };
}

const AUDIENCES = ['points', 'every_tap', 'first_tap', 'visits', 'crew'] as const satisfies readonly OfferAudience['type'][];
function checkAudience(check: Check, audience: OfferAudience | undefined, cost: number): OfferAudience {
  const type = audience === undefined ? (cost > 0 ? 'points' : 'every_tap') : audience?.type;
  check.oneOf('audience.type', type, AUDIENCES);
  // For points, or for being here: never both.
  if (type === 'points' && cost === 0) check.add('cost', 'too_small');
  if (type !== 'points' && cost > 0) check.add('cost', 'too_big');
  if (audience?.type === 'visits') return { type: 'visits', from: check.int('audience.from', audience.from, OFFER.visitsFrom[0], OFFER.visitsFrom[1]) };
  if (audience?.type === 'crew') return { type: 'crew', people: check.int('audience.people', audience.people, OFFER.crew[0], OFFER.crew[1]) };
  return { type: type as 'points' };
}

function checkOffer(ctx: Ctx, input: Omit<OfferInput, 'photo'>, old: OfferRow | undefined, live: boolean) {
  const check = new Check();
  const title = check.l10n('title', input.title, TEXT.offerTitle, true);
  const terms = check.l10n('terms', input.terms, TEXT.offerTerms);
  const reward = checkReward(check, input.reward);
  const cost = check.int('cost', input.cost, OFFER.minCost, OFFER.maxCost);
  if (Number.isInteger(cost) && cost % OFFER.costStep !== 0) check.add('cost', 'format');
  const taken = old ? claimsOf(ctx, old.id).taken : 0;
  const stock = input.stock === null || input.stock === undefined ? null : check.int('stock', input.stock, Math.max(1, taken), OFFER.maxStock);
  const perGuest = input.perGuest === null || input.perGuest === undefined ? null : check.int('perGuest', input.perGuest, 1, OFFER.maxStock);
  const validFrom = input.validFrom ?? null;
  const validTo = input.validTo ?? null;
  if (validFrom !== null && !isIso(validFrom)) check.add('validFrom', 'format');
  if (validTo !== null) {
    if (!isIso(validTo)) check.add('validTo', 'format');
    else if (validFrom !== null && ms(validTo) <= ms(validFrom)) check.add('validTo', 'too_small');
    else if (live && ms(validTo) <= ctx.now && validTo !== old?.validTo) check.add('validTo', 'in_past');
  }
  const window = checkWindow(check, input.window);
  const audience = checkAudience(check, input.audience, cost);
  const keep = input.keep ?? 'short';
  check.oneOf('keep', keep, ['short', 'today', 'week']);
  const daily = input.daily === null || input.daily === undefined ? null : check.int('daily', input.daily, DAILY.perDay[0], DAILY.perDay[1]);
  // A reward for the third visit or for a whole table is not one to hand to anybody.
  if (daily !== null && audience.type !== 'points' && audience.type !== 'every_tap') check.add('daily', 'unknown');
  check.done();
  refuseAlcohol({ title, terms });
  return { title, terms, reward, cost, stock, perGuest, validFrom, validTo, window, audience, keep, daily };
}

function ensurePlace(ctx: Ctx, venue: VenueRow, offer: OfferRow): void {
  if (!holdsPlace(ctx, offer)) return;
  const max = limitsOf(ctx, venue).activeOffers;
  if (activeOffers(ctx, venue.id).filter((row) => row.id !== offer.id).length >= max) overLimit('offers', max);
}

function bizStory(ctx: Ctx, venue: VenueRow, story: StoryRow): BizStory {
  const { id, photo, video, text, action, publishedAt, expiresAt } = story;
  return {
    id, photo, ...(video && expiresAt > ctx.at && { video }), text, action, publishedAt, expiresAt,
    live: liveStories(ctx, venue).some((row) => row.id === id), views: story.baseViews + ctx.db.by('storySeen', 'storyId', id).length,
  };
}

export const promo: Handlers = forUsers({
  'biz.offers.list': (ctx, { venueId }) =>
    ctx.db.by('offers', 'venueId', venueId).filter(({ removedAt }) => removedAt === null).sort(newest((row) => row.createdAt)).map((row) => bizOffer(ctx, row)),
  'biz.offers.save'(ctx, { venueId, offerId, offer: input, publish }) {
    const venue = venueOf(ctx, { venueId });
    const old = offerId === undefined ? undefined : offerRow(ctx, venue.id, offerId);
    const published = old?.published === true || publish === true;
    const clean = checkOffer(ctx, input ?? ({} as typeof input), old, published);
    if (published && !old?.published && venue.status === 'suspended') return notAllowed('state');
    const row: OfferRow = {
      id: old?.id ?? newId(ctx), venueId: venue.id, ...clean, photo: newPhoto(ctx, 'photo', input.photo, 'offer', old?.photo ?? null), published,
      publishedAt: old?.published ? (old.publishedAt ?? old.createdAt) : published ? ctx.at : null, paused: old?.paused ?? false, createdAt: old?.createdAt ?? ctx.at, removedAt: null,
    };
    // Changing an offer that already waits for a bigger plan takes nobody's place.
    if (!old || !holdsPlace(ctx, old)) ensurePlace(ctx, venue, row);
    return bizOffer(ctx, ctx.db.put('offers', row));
  },
  'biz.offers.setPaused'(ctx, { venueId, offerId, paused }) {
    const venue = venueOf(ctx, { venueId });
    const offer = offerRow(ctx, venue.id, offerId);
    const check = new Check();
    check.oneOf('paused', paused, [true, false]);
    check.done();
    if (!offer.published) return notAllowed('state');
    if (offer.paused === paused) return bizOffer(ctx, offer);
    ensurePlace(ctx, venue, { ...offer, paused });
    return bizOffer(ctx, ctx.db.patch('offers', offer.id, { paused }));
  },
  'biz.offers.remove'(ctx, { venueId, offerId }) {
    const offer = ctx.db.get('offers', offerId);
    if (offer?.venueId === venueId && offer.removedAt === null) ctx.db.patch('offers', offer.id, { removedAt: ctx.at });
    return { ok: true };
  },

  'biz.stories.list'(ctx, { venueId }) {
    const venue = venueOf(ctx, { venueId });
    return ctx.db.by('stories', 'venueId', venueId)
      .filter((story) => story.removedAt === null && story.publishedAt > iso(ctx.now - 30 * DAY) && story.publishedAt <= ctx.at)
      .sort(newest((row) => row.publishedAt))
      .map((row) => bizStory(ctx, venue, row));
  },
  'biz.stories.publish'(ctx, { venueId, story }) {
    needFlag(ctx, 'stories');
    const venue = venueOf(ctx, { venueId });
    const check = new Check();
    const text = check.l10n('text', story?.text, TEXT.story, !story?.photo);
    check.oneOf('hours', story?.hours, LIMITS.storyHours);
    // Whoever cannot play it still has something to look at.
    if (story?.video && !story.photo) check.add('photo', 'required');
    if (story?.action) check.oneOf('action', story.action.to, ['offer', 'event', 'menu']);
    check.done();
    refuseAlcohol({ text });
    if (venue.status !== 'verified') return notAllowed('state');
    const max = limitsOf(ctx, venue).liveStories;
    if (max === 0) return notAllowed('plan');
    if (storiesNow(ctx, venue.id).length >= max) return overLimit('stories', max);
    const { action } = story;
    if (action?.to === 'offer') offerRow(ctx, venue.id, action.id);
    else if (action?.to === 'menu') {
      if (!hasMenu(ctx, venue.id)) return notFound();
    } else if (action) {
      const event = ctx.db.get('events', action.id);
      if (!event || event.venueId !== venue.id || event.removedAt !== null || event.cancelled || eventEnd(event) <= ctx.now) return notFound();
    }
    const row = ctx.db.put('stories', {
      id: newId(ctx), venueId: venue.id, photo: newPhoto(ctx, 'photo', story.photo, 'story', null), ...(story.video && { video: attachFilm(ctx, 'video', story.video) }), text, action: !action ? null : action.to === 'menu' ? { to: 'menu' } : { to: action.to, id: action.id },
      publishedAt: ctx.at, expiresAt: iso(ctx.now + story.hours * HOUR), removedAt: null, baseViews: 0,
    });
    return { ...bizStory(ctx, venue, row), live: isLiveStory(ctx, row) };
  },
  'biz.stories.remove'(ctx, { venueId, storyId }) {
    const story = ctx.db.get('stories', storyId);
    if (story?.venueId === venueId && story.removedAt === null) ctx.db.patch('stories', story.id, { removedAt: ctx.at });
    return { ok: true };
  },

  'biz.reviews.list'(ctx, args) {
    const rows = ctx.db.by('reviews', 'venueId', args.venueId).filter(({ reply }) => !args.unanswered || reply === null).sort(newest((row) => row.at));
    return page(rows, args, (row) => row.id, (row) => reviewView(ctx, row));
  },
  'biz.reviews.reply'(ctx, { venueId, reviewId, text }) {
    const review = ctx.db.get('reviews', reviewId);
    const venue = venueOf(ctx, { venueId });
    if (review?.venueId !== venue.id) return notFound();
    if (text === null) return reviewView(ctx, ctx.db.patch('reviews', review.id, { reply: null }));
    const check = new Check();
    const words = check.text('text', text, TEXT.reply, { required: true });
    check.done();
    if (review.reply?.text === words) return reviewView(ctx, review);
    // A corrected answer does not ring a second time.
    if (review.reply === null) {
      notify(ctx, { to: review.personId, kind: 'review_reply', link: { to: 'venue', venueId: venue.id }, vars: { venue: venue.name, text: words } });
    }
    return reviewView(ctx, ctx.db.patch('reviews', review.id, { reply: { text: words, at: ctx.at } }));
  },
});
