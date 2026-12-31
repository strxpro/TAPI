import { defineFeature } from '../../shell/routes';
import { wearLetters } from './letters';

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
    /** Another address of the account: the address, then six digits that arrive there. */
    'new-email': { params: Record<never, never>; result: void };
    /** „Twoje dane”: the face, the name, the nick, the phone and the year of birth. */
    'my-data': { params: Record<never, never>; result: void };
  }
}

wearLetters();

export default defineFeature({
  cards: { settings: () => import('./Card') },
  routes: {
    'guest.settings': () => import('./Settings'),
    'guest.feel': () => import('./Feel'),
    'guest.privacy': () => import('./Privacy'),
    'guest.account': () => import('./Account'),
    'guest.help': () => import('./Help'),
  },
  sheets: { language: () => import('./Language'), 'sign-out': () => import('./SignOut'), erase: () => import('./Erase'), 'new-email': () => import('./NewEmail'), 'my-data': () => import('./Dane') },
});
