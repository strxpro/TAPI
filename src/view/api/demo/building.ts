/**
 * What stands in the contract and has no handler in the demo yet. Whoever writes the handler takes its name off the list in
 * the same commit: `demo.test.ts` fails when the list and the handlers disagree, in either direction.
 * The live engine has its own list, `../building.ts`.
 */
import type { MethodName } from '../contract';

export const BUILDING: ReadonlySet<MethodName> = new Set<MethodName>([
  'venues.viewed', 'biz.results.setBill', 'biz.redeem.recent', 'biz.stickers.order', 'biz.plan.setRenewal',
  'biz.invoices.list', 'biz.invoices.data', 'biz.invoices.saveData',
  'plans.options', 'plans.refill', 'plans.rename', 'plans.today',
  // The city and its venues: migrations 0024 and 0025.
  'venues.nearby', 'search.suggest', 'map.stats', 'follows.list', 'follows.set', 'follows.seen',
  'biz.recommend.list', 'biz.recommend.set', 'biz.recommend.arrange', 'biz.recommend.refuse',
  // Visiting cards and the look of a photo: migration 0023.
  'venues.cards', 'biz.photos.setLook',
  // Me, friends, chat
  'profile.checkHandle', 'profile.counts', 'profile.wishes', 'profile.wish', 'collections.list',
  'collections.get', 'collections.save', 'collections.put', 'collections.remove', 'collections.import',
  'friends.invited', 'friends.find', 'friends.ask', 'friends.asks', 'friends.answer',
  'friends.cancelAsk', 'friends.badge', 'friends.here', 'friends.endHere', 'friends.comeOver',
  'talks.search', 'talks.around', 'talks.photos', 'talks.forward', 'account.devices',
  'account.signOutDevice', 'account.signOutOthers', 'admin.wishes.list',
]);
