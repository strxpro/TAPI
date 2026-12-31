import { defineFeature } from '../../shell/routes';

declare module '../../shell/sheets' {
  interface SheetMap {
    /** What the account knows about the person, to be changed. */
    profile: { params: Record<never, never>; result: void };
  }
}

export default defineFeature({
  routes: {
    'guest.saved': () => import('./Saved'),
    'guest.interests': () => import('./Interests'),
  },
  cards: { points: () => import('./Points'), saved: () => import('./Kept') },
  sheets: { worlds: () => import('./WorldsSheet'), profile: () => import('./Profile') },
});
