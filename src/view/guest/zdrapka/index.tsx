import { defineFeature } from '../../shell/routes';

declare module '../../shell/routes' {
  interface RouteParams {
    /** „Niespodzianka dnia” on the whole screen. */
    'guest.surprise': Record<never, never>;
  }
}
export default defineFeature({ routes: { 'guest.surprise': () => import('./Ekran') } });
