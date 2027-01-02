import { defineFeature } from '../../shell/routes';
import type { Id } from '../../api/contract';

declare module '../../shell/routes' {
  interface RouteParams {
    /** All the rewards of the town. `q`: what stands in the glass from the start. */
    'guest.shop': { q?: string };
    'guest.reward': { offerId: Id; venueId: Id };
  }
}

export default defineFeature({
  routes: {
    'guest.visits': () => import('./Visits'),
    'guest.shop': () => import('./Sklep').then(({ SklepScreen }) => ({ default: SklepScreen })),
    'guest.reward': () => import('./Nagroda'),
  },
});
