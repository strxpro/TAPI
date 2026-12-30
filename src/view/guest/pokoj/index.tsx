import type { Id } from '../../api/contract';
import { defineFeature } from '../../shell/routes';

declare module '../../shell/sheets' {
  interface SheetMap {
    'room-people': { params: { roomId: Id }; result: void };
    /** Any place in the city, for the vote. */
    'room-place': { params: Record<string, never>; result: { venueId: Id } };
    'room-message': { params: { roomId: Id; messageId: Id; authorId: Id; author: string; mine: boolean; text: string }; result: void };
    'room-photo': { params: { roomId: Id; photoId: Id }; result: void };
  }
}

export default defineFeature({
  routes: { 'guest.room': () => import('./Room') },
  sheets: {
    'room-people': () => import('./PeopleSheet'),
    'room-place': () => import('./PlaceSheet'),
    'room-message': () => import('./MessageSheet'),
    'room-photo': () => import('./PhotoSheet'),
  },
});
