/** The time capsule: closed together, opened on a day or when somebody comes back to the place. */
import type { Id } from '../../api/contract';
import { defineFeature } from '../../shell/routes';

declare module '../../shell/routes' {
  interface RouteParams {
    'guest.capsule': { capsuleId: Id };
    /** A new one. With a friend, a crew or a place already chosen. */
    'guest.capsule-new': { personId?: Id; talkId?: Id; venueId?: Id };
  }
}
declare module '../../shell/sheets' {
  interface SheetMap {
    'capsule-words': { params: Record<string, never>; result: { text: string } };
    'capsule-voice': { params: Record<string, never>; result: { file: Blob; seconds: number; wave: number[] } };
    'capsule-more': { params: { capsuleId: Id }; result: void };
  }
}

export default defineFeature({
  routes: { 'guest.capsule': () => import('./Capsule'), 'guest.capsule-new': () => import('./New') },
  sheets: { 'capsule-words': () => import('./WordsSheet'), 'capsule-voice': () => import('./VoiceSheet'), 'capsule-more': () => import('./More') },
});
