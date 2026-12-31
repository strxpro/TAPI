/** The postcard of the day: where I have really been today, as one card that puts itself together and can be sent. */
import type { DateKey, Id } from '../../api/contract';
import { defineFeature } from '../../shell/routes';

declare module '../../shell/routes' {
  interface RouteParams {
    /** `day`: the card of that very day. Without it: of today, in the morning still of yesterday. */
    'guest.postcard': { day?: DateKey };
  }
}
declare module '../../shell/sheets' {
  interface SheetMap {
    /** Which of my open capsules the card goes to. `null`: into a new one. */
    'postcard-capsule': { params: Record<string, never>; result: { capsuleId: Id | null } };
  }
}

export default defineFeature({
  routes: { 'guest.postcard': () => import('./Postcard') },
  sheets: { 'postcard-capsule': () => import('./ToCapsule') },
});
