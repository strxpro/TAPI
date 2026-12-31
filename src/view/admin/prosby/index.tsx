import { defineFeature } from '../../shell/routes';

declare module '../../shell/routes' {
  interface RouteParams {
    /** What people ask for: cities, languages, places. */
    'admin.wishes': Record<never, never>;
  }
}

export default defineFeature({ routes: { 'admin.wishes': () => import('./Wishes') } });
