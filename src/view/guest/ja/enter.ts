import { tOf } from '../../i18n/core';
import { feel, say, type Press } from '../../kit';
import { worlds } from '../../shell/app';
import type { World } from '../../shell/routes';
import { copy } from './copy';

/** Into another world, with its colour flooding from the touched point. */
export async function enterWorld(world: World, press: Press): Promise<void> {
  if ((await worlds.enter(world, { origin: press.point })) !== 'refused') return;
  feel('odmowa');
  say(tOf(copy)('closed'));
}
