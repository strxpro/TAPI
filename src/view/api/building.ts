/**
 * What stands in the contract and is not ready in the live engine: no database function yet. The client refuses these at
 * once, in words, instead of asking a server that cannot answer. Whoever writes the function takes its name off the list
 * in the same commit: `npm test -- backend/zgodnosc` fails when the list and the database disagree, in either direction.
 * The demo has its own list, `demo/building.ts`. An empty list stays: the next thing will be built the same way.
 */
import { ApiError, type MethodName } from './contract';

export const BUILDING: ReadonlySet<MethodName> = new Set<MethodName>([
  'towns.get',
  'biz.logo.set',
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

/** Reads as „To jest teraz wyłączone”: true, short, and there is nothing to try again. */
export const underConstruction = (): ApiError<'not_allowed'> => new ApiError('not_allowed', { reason: 'off' });
