import { defineFeature } from '../../shell/routes';
import type { DocId } from '../../legal';

declare module '../../shell/routes' {
  interface RouteParams {
    /** Vibrations and sound, to be tried out. */
    'guest.feel': Record<never, never>;
    /** Signing out and deleting the account. */
    'guest.account': Record<never, never>;
    /** A legal document. `section` is the id of the part to open at. */
    'guest.legal': { doc: DocId; section?: string };
  }
}

export default defineFeature({
  routes: {
    'guest.settings': () => import('./Settings'),
    'guest.feel': () => import('./Feel'),
    'guest.privacy': () => import('./Privacy'),
    'guest.account': () => import('./Account'),
    'guest.help': () => import('./Help'),
    'guest.legal': () => import('./Legal'),
  },
  sheets: { language: () => import('./Language') },
});
