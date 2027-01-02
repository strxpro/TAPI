/** Stories of places and of friends: watching them one after another, and adding my own. */
import type { Id, VenueRef } from '../../api/contract';
import { defineFeature } from '../../shell/routes';

declare module '../../shell/routes' {
  interface RouteParams {
    /** The stories of one person, then of the next ones with something new. `momentId`: begins at this one. `venueId`: only those told at this place. */
    'guest.moment': { personId: Id; momentId?: Id; venueId?: Id };
    /** A new one. `venueId`: already pinned to this place. */
    'guest.moment-new': { venueId?: Id };
  }
}
declare module '../../shell/sheets' {
  interface SheetMap {
    /** Who has seen a story of mine, and whom it is hidden from. */
    'moment-views': { params: { momentId: Id }; result: void };
    /** What can be done about a story of somebody else. */
    'moment-more': { params: { momentId: Id; personId: Id; name: string }; result: void };
    'moment-place': { params: Record<string, never>; result: { venue: VenueRef } };
    'moment-hide': { params: { personIds: readonly Id[] }; result: { personIds: Id[] } };
  }
}

export default defineFeature({
  routes: {
    'guest.stories': () => import('./Stories'),
    'guest.moment': () => import('./Viewer'),
    'guest.moment-new': () => import('./New'),
  },
  sheets: {
    'moment-views': () => import('./Views'),
    'moment-more': () => import('./More'),
    'moment-place': () => import('./Place'),
    'moment-hide': () => import('./Hide'),
  },
});
