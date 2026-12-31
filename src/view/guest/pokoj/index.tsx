import type { Id } from '../../api/contract';
import { defineFeature } from '../../shell/routes';

declare module '../../shell/sheets' {
  interface SheetMap {
    /** Any place in the city, for the vote. */
    'room-place': { params: Record<string, never>; result: { venueId: Id } };
  }
}

export default defineFeature({
  routes: { 'guest.room': () => import('./Room') },
  sheets: { 'room-place': () => import('./PlaceSheet') },
});
