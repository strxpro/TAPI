import type { Iso } from '../../api/contract';
import { defineFeature } from '../../shell/routes';

declare module '../../shell/routes' {
  interface RouteParams {
    /** What goes on in the town: today, at the weekend, later. */
    'guest.events': Record<never, never>;
    /** Every place of the town as a list, with the filters of the search. */
    'guest.places': {
      /** Only what is open at this hour. */
      at?: Iso;
    };
  }
}
declare module '../../shell/sheets' {
  interface SheetMap {
    /** Which town the app shows: from the location or typed. */
    town: { params: Record<never, never>; result: void };
  }
}

export default defineFeature({
  routes: {
    'guest.city': () => import('./City'),
    'guest.events': () => import('./Events'),
    'guest.places': () => import('./Places'),
    'guest.event': () => import('./Event'),
  },
  sheets: { town: () => import('./Town') },
});
