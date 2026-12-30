import type { Id } from '../../api/contract';
import { router, worlds } from '../../shell/app';
import type { Place } from '../../shell/routes';
import type { Point } from '../../shell/router';

/** A look from another world, as a guest or as the owner. The first way back leads home to the panel, not into that world. */
export async function visit(place: Place, back: Id, options: { venueId?: Id; origin: Point }): Promise<void> {
  if ((await worlds.open(place, options)) !== 'entered') return;
  const free = router.block(router.screen.key, () => {
    free();
    void worlds.open({ name: 'admin.venue', params: { venueId: back } });
    return true;
  });
}
