import type { LocalDraft } from '../../api';
import type { Id, LatLng, NewPhoto } from '../../api/contract';
import { defineFeature } from '../../shell/routes';

/** What goes to a conversation from another place of the app. `forward`: a message of the conversation `from`. */
export type Sent = { what: 'venue' | 'plan' | 'event' | 'offer' | 'booking'; id: Id } | { what: 'forward'; id: Id; from: Id } | { what: 'here'; here: { venueId: Id } | { point: LatLng } } | {
  what: 'photo'; photo: NewPhoto; text?: string;
  /** Whoever asks can also send it past TAPI: the sheet offers that to somebody who has nobody here yet, and answers `outside`. */
  outside?: boolean;
  /** Whoever asks says by itself that it went. */
  quiet?: boolean;
};

/** What the plus opens at. Nothing: everything there is. */
export type AddStep = 'camera' | 'library' | 'place' | 'plan' | 'event' | 'offer' | 'booking' | 'poll' | 'draw' | 'eta' | 'here' | 'stickers';

declare module '../../shell/routes' {
  interface RouteParams {
    /** One screen for a pair, a crew and an evening. `at`: opens at this message. */
    'guest.talk': { talkId: Id; at?: Id };
    'guest.talk-about': { talkId: Id };
    'guest.talk-photos': { talkId: Id };
    /** An opened link to a crew, before joining. */
    'guest.talk-join': { code: string };
  }
}
declare module '../../shell/sheets' {
  interface SheetMap {
    /** A new crew. Answers with its conversation. `personIds`: already chosen. */
    'talk-new': { params: { personIds?: Id[] }; result: { talkId: Id } };
    /** „Wyślij do…”: chooses the conversations and sends it there. */
    'talk-to': { params: Sent; result: { talkIds: Id[]; outside?: boolean } };
    /** The plus of a conversation. Answers with what is to be sent. */
    'talk-add': { params: { talkId: Id; step?: AddStep }; result: LocalDraft };
    /** One message: who reacted, who read, and reporting it. */
    'talk-who': { params: { talkId: Id; messageId: Id }; result: void };
    /** Words in one conversation. Answers with the message to show. */
    'talk-search': { params: { talkId: Id }; result: { messageId: Id } };
    /** Friends to bring into a conversation. */
    'talk-people': { params: { talkId: Id }; result: void };
  }
}

export default defineFeature({
  routes: {
    'guest.talk': () => import('./Talk'),
    'guest.talk-about': () => import('./About'),
    'guest.talk-photos': () => import('./Gallery'),
    'guest.talk-join': () => import('./Join'),
  },
  sheets: {
    'talk-new': () => import('./NewCrew'),
    'talk-to': () => import('./SendTo'),
    'talk-add': () => import('./Tray'),
    'talk-who': () => import('./Who'),
    'talk-search': () => import('./Search'),
    'talk-people': () => import('./MorePeople'),
  },
});
