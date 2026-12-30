import { defineFeature } from '../../shell/routes';

declare module '../../shell/sheets' {
  interface SheetMap {
    /** Takes the venue out of TAPI for good: what goes with it, its name typed by hand, a hold. */
    'venue-remove': { params: Record<never, never>; result: true };
  }
}

export default defineFeature({
  routes: { 'biz.settings': () => import('./Settings') },
  sheets: { 'venue-remove': () => import('./Remove') },
});
