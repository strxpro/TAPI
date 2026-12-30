import { defineFeature } from '../../shell/routes';

declare module '../../shell/routes' {
  interface RouteParams {
    /** Vibrations and sound, to be tried out. */
    'guest.feel': Record<never, never>;
    /** Signing out and deleting the account. */
    'guest.account': Record<never, never>;
  }
}

export default defineFeature({
  routes: {
    'guest.settings': () => import('./Settings'),
    'guest.feel': () => import('./Feel'),
    'guest.privacy': () => import('./Privacy'),
    'guest.account': () => import('./Account'),
    'guest.help': () => import('./Help'),
  },
  sheets: { language: () => import('./Language') },
});
