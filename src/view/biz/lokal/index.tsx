import { defineFeature } from '../../shell/routes';

declare module '../../shell/routes' {
  interface RouteParams {
    /** The page of the venue, drawn by the guest's own screen. */
    'biz.preview': Record<never, never>;
  }
}

export default defineFeature({
  routes: {
    'biz.venue': () => import('./Venue'),
    'biz.card': () => import('./Card'),
    'biz.photos': () => import('./Photos'),
    'biz.hours': () => import('./Hours'),
    'biz.preview': () => import('./Preview'),
  },
});
