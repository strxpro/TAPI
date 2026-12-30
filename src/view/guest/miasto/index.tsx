import { defineFeature } from '../../shell/routes';

declare module '../../shell/routes' {
  interface RouteParams {
    /** What goes on in the city: today, at the weekend, later. */
    'guest.events': Record<never, never>;
  }
}

export default defineFeature({
  routes: {
    'guest.city': () => import('./City'),
    'guest.events': () => import('./Events'),
    'guest.event': () => import('./Event'),
    'guest.stories': () => import('./Stories'),
  },
});
