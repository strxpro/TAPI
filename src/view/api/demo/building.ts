/**
 * What stands in the contract and has no handler in the demo yet. Whoever writes the handler takes its name off the list in
 * the same commit: `demo.test.ts` fails when the list and the handlers disagree, in either direction.
 * The live engine has its own list, `../building.ts`.
 */
import type { MethodName } from '../contract';

export const BUILDING: ReadonlySet<MethodName> = new Set<MethodName>([
  'friends.page',
  'friends.map',
  'moments.circles',
  'moments.at',
  'moments.add',
  'moments.remove',
  'moments.seen',
  'moments.seenBy',
  'moments.hideFrom',
  'moments.hidden',
  'moments.setHidden',
  'moments.reply',
  'moments.react',
  'capsules.list',
  'capsules.get',
  'capsules.create',
  'capsules.put',
  'capsules.takeBack',
  'capsules.seal',
  'capsules.open',
  'capsules.removeThing',
  'capsules.leave',
  'groups.list',
  'groups.publish',
  'groups.unpublish',
  'groups.ask',
  'groups.cancelAsk',
  'groups.asks',
  'groups.answer',
]);
