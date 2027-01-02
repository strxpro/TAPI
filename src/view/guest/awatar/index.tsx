import { defineFeature } from '../../shell/routes';

declare module '../../shell/routes' {
  interface RouteParams {
    /** „Twój profil”. `at`: straight to the nick, for somebody who has none. */
    'guest.profile': { at?: 'handle' };
    /** The maker of a drawn face: starts from the one drawn last. */
    'guest.avatar': Record<never, never>;
  }
}

export default defineFeature({ routes: { 'guest.profile': () => import('./Profil'), 'guest.avatar': () => import('./Kreator') } });
