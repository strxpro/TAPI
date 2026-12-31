import type { Id } from '../../api/contract';
import { defineFeature } from '../../shell/routes';

declare module '../../shell/routes' {
  interface RouteParams {
    /** Places of our list: when each was checked, and who has written about it. */
    'admin.catalog': Record<never, never>;
    'admin.venue-new': Record<never, never>;
    'admin.venue-file': Record<never, never>;
    'admin.venue-suspend': { venueId: Id };
  }
}
declare module '../../shell/sheets' {
  interface SheetMap {
    'admin-plan': { params: { venueId: Id }; result: undefined };
  }
}

export default defineFeature({
  routes: {
    'admin.venues': () => import('./Venues'),
    'admin.catalog': () => import('./Catalog'),
    'admin.venue': () => import('./Venue'),
    'admin.venue-new': () => import('./NewVenue'),
    'admin.venue-file': () => import('./FromFile'),
    'admin.venue-suspend': () => import('./Suspend'),
  },
  sheets: { 'admin-plan': () => import('./PlanSheet') },
});
