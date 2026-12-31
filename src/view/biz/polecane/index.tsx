import { defineFeature } from '../../shell/routes';
import type { Id } from '../../api/contract';

declare module '../../shell/routes' {
  interface RouteParams {
    /** Venues this one recommends to its guests, and the ones that recommend it. */
    'biz.recommend': Record<never, never>;
  }
}
declare module '../../shell/sheets' {
  interface SheetMap {
    /** Another venue, found by its name. `except`: already chosen. */
    'recommend-pick': { params: { venueId: Id; except: readonly Id[] }; result: Id };
  }
}

export default defineFeature({
  routes: { 'biz.recommend': () => import('./Recommend') },
  sheets: { 'recommend-pick': () => import('./Pick') },
});
