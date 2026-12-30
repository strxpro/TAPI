import { defineFeature } from '../../shell/routes';

declare module '../../shell/routes' {
  interface RouteParams {
    /** What may arrive on the phone, and the phone's own permission. */
    'guest.notifications': Record<never, never>;
  }
}

export default defineFeature({
  routes: {
    'guest.inbox': () => import('./Inbox'),
    'guest.notifications': () => import('./Topics'),
  },
});
