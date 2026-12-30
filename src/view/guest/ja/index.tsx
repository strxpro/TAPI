import { defineFeature } from '../../shell/routes';

declare module '../../shell/sheets' {
  interface SheetMap {
    /** The person's own name and photo. */
    profile: { params: Record<never, never>; result: void };
  }
}

export default defineFeature({
  routes: {
    'guest.me': () => import('./Me'),
    'guest.saved': () => import('./Saved'),
    'guest.interests': () => import('./Interests'),
  },
  sheets: { worlds: () => import('./WorldsSheet'), profile: () => import('./Profile') },
});
