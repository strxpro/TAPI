import { defineFeature } from '../../shell/routes';

/** Which venues stand behind a number of the first screen. */
export type VenueSet = 'paying' | 'trial' | 'free' | 'quiet';

declare module '../../shell/routes' {
  interface RouteParams {
    'admin.goal': Record<never, never>;
    'admin.business-venues': { which: VenueSet };
  }
}

export default defineFeature({
  routes: {
    'admin.business': () => import('./Business'),
    'admin.goal': () => import('./Goal'),
    'admin.business-venues': () => import('./Venues'),
    'admin.flags': () => import('./Flags'),
  },
});
