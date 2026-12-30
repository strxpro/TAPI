import { defineFeature } from '../../shell/routes';

declare module '../../shell/routes' {
  interface RouteParams {
    /** Vibrations and sound, to be tried out. */
    'guest.feel': Record<never, never>;
    /** Signing out and deleting the account. */
    'guest.account': Record<never, never>;
  }
}
declare module '../../shell/sheets' {
  interface SheetMap {
    /** One question before signing out. */
    'sign-out': { params: Record<never, never>; result: void };
    /** What goes with the account, and the hold that deletes it. */
    erase: { params: Record<never, never>; result: void };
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
  sheets: { language: () => import('./Language'), 'sign-out': () => import('./SignOut'), erase: () => import('./Erase') },
});
