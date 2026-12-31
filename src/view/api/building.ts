/**
 * What stands in the contract and is not ready in the live engine: no database function yet. The client refuses these at
 * once, in words, instead of asking a server that cannot answer. Whoever writes the function takes its name off the list
 * in the same commit: `npm test -- backend/zgodnosc` fails when the list and the database disagree, in either direction.
 * The demo has its own list, `demo/building.ts`. An empty list stays: the next thing will be built the same way.
 */
import { ApiError, type MethodName } from './contract';

export const BUILDING: ReadonlySet<MethodName> = new Set<MethodName>([
  // Visiting cards and the look of a photo: migration 0023.
  'venues.cards', 'biz.photos.setLook',
  'venues.viewed', 'biz.results.setBill', 'biz.redeem.recent', 'biz.stickers.order', 'biz.plan.setRenewal',
  'biz.invoices.list', 'biz.invoices.data', 'biz.invoices.saveData',
  'plans.options', 'plans.refill', 'plans.rename', 'plans.today',
  // The city and its venues: migrations 0024 and 0025.
  'venues.nearby', 'search.suggest', 'map.stats', 'follows.list', 'follows.set', 'follows.seen',
  'biz.recommend.list', 'biz.recommend.set', 'biz.recommend.arrange', 'biz.recommend.refuse',
  // Me, friends, chat
  'profile.checkHandle', 'profile.counts', 'profile.wishes', 'profile.wish', 'collections.list',
  'collections.get', 'collections.save', 'collections.put', 'collections.remove', 'collections.import',
  'friends.invited', 'friends.find', 'friends.ask', 'friends.asks', 'friends.answer',
  'friends.cancelAsk', 'friends.badge', 'friends.here', 'friends.endHere', 'friends.comeOver',
  'talks.search', 'talks.around', 'talks.photos', 'talks.forward', 'account.devices',
  'account.signOutDevice', 'account.signOutOthers', 'admin.wishes.list',
]);

/** Reads as „To jest teraz wyłączone”: true, short, and there is nothing to try again. */
export const underConstruction = (): ApiError<'not_allowed'> => new ApiError('not_allowed', { reason: 'off' });
