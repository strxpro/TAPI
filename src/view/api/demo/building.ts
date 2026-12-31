/**
 * What stands in the contract and has no handler in the demo yet. Whoever writes the handler takes its name off the list in
 * the same commit: `demo.test.ts` fails when the list and the handlers disagree, in either direction.
 * The live engine has its own list, `../building.ts`.
 */
import type { MethodName } from '../contract';

export const BUILDING: ReadonlySet<MethodName> = new Set<MethodName>([
  // Visiting cards and the look of a photo: migration 0023.
  'venues.cards', 'biz.photos.setLook',
]);
