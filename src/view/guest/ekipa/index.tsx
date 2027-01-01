import type { Id } from '../../api/contract';
import { defineFeature } from '../../shell/routes';

declare module '../../shell/routes' {
  interface RouteParams {
    /** The page of one friend: where they are, their stories, what we share. */
    'guest.friend': { personId: Id };
    /** My crews and the open groups of the town. */
    'guest.groups': Record<string, never>;
    /** All my time capsules. */
    'guest.capsules': Record<string, never>;
  }
}
declare module '../../shell/sheets' {
  interface SheetMap {
    /** The link, the QR and the code: to my crew, or to one evening (its code never needs asking for). */
    'crew-invite': { params: { kind: 'friend' } | { kind: 'room'; code: string; name: string }; result: void };
    'crew-friends': { params: Record<string, never>; result: void };
    'crew-new': { params: Record<string, never>; result: { roomId: Id } };
    'crew-code': { params: Record<string, never>; result: void };
    /** The one „+” of the conversations: write to somebody, a crew, an evening, a capsule or a code. */
    'crew-start': { params: Record<string, never>; result: void };
    /** One person. With `roomId` also what the host of that evening may do. */
    'crew-person': { params: { personId: Id; roomId?: Id }; result: void };
    /** One crew: its people, and whether others in the town may ask to join. */
    'crew-open': { params: { talkId: Id }; result: void };
  }
}

export default defineFeature({
  routes: {
    'guest.crew': () => import('./Crew'),
    'guest.invite': () => import('./Invite'),
    'guest.ranking': () => import('./Ranking'),
    'guest.friend': () => import('./Friend'),
    'guest.groups': () => import('./Groups'),
    'guest.capsules': () => import('./Capsules'),
  },
  sheets: {
    'crew-invite': () => import('./InviteSheet'),
    'crew-friends': () => import('./FriendsSheet'),
    'crew-new': () => import('./NewEvening'),
    'crew-code': () => import('./CodeSheet'),
    'crew-start': () => import('./StartSheet'),
    'crew-person': () => import('./PersonSheet'),
    'crew-open': () => import('./OpenSheet'),
  },
});
