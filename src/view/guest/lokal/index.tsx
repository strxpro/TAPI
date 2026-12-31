import { defineFeature } from '../../shell/routes';
import type { Id, SocialTarget } from '../../api/contract';

declare module '../../shell/routes' {
  interface RouteParams {
    /** The photographs of a venue, one after another, the size of the screen. */
    'guest.photos': { venueId: Id; at?: number };
    /** What one friend has shown from this venue. */
    'guest.moments-here': { venueId: Id; personId: Id };
  }
}

declare module '../../shell/sheets' {
  interface SheetMap {
    /** Everything else one can do with a venue: way, link, report, rules. */
    'venue-more': { params: { venueId: Id }; result: void };
    /** Sends a venue to one of my evenings, to a new one, or as a link. */
    /** `who`: chosen already on the page of the venue. */
    'venue-invite': { params: { venueId: Id; who?: readonly Id[] }; result: void };
    /** Words to a venue: only for it, or a review for everybody. */
    letter: { params: { venueId: Id }; result: void };
    /** The card of a venue that Google draws itself. */
    google: { params: { venueId: Id }; result: void };
    /** The same as `report`, for what friends share: a story, a thing from a capsule, an open group. */
    'report-social': { params: { target: SocialTarget; targetId: Id }; result: void };
  }
}

export default defineFeature({
  routes: {
    'guest.venue': () => import('./Venue'),
    'guest.menu': () => import('./Menu'),
    'guest.reviews': () => import('./Reviews'),
    'guest.photos': () => import('./Photos'),
    'guest.moments-here': () => import('./Moments'),
  },
  sheets: { offer: () => import('./Offer'), letter: () => import('./LetterSheet'), google: () => import('./GoogleSheet'), report: () => import('./Report'), 'report-social': () => import('./Report'), 'venue-more': () => import('./More'), 'venue-invite': () => import('./InviteCrew') },
});
