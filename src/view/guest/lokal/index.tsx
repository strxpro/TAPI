import { defineFeature } from '../../shell/routes';
import type { Id } from '../../api/contract';

declare module '../../shell/routes' {
  interface RouteParams {
    /** The photographs of a venue, one after another, the size of the screen. */
    'guest.photos': { venueId: Id; at?: number };
  }
}

export default defineFeature({
  routes: {
    'guest.venue': () => import('./Venue'),
    'guest.menu': () => import('./Menu'),
    'guest.reviews': () => import('./Reviews'),
    'guest.photos': () => import('./Photos'),
  },
  sheets: { offer: () => import('./Offer'), report: () => import('./Report') },
});
