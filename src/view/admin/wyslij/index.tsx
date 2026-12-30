import type { Audience, BroadcastLink, Id, Iso, L10n } from '../../api/contract';
import { defineFeature } from '../../shell/routes';

declare module '../../shell/sheets' {
  interface SheetMap {
    'send-text': { params: { title: L10n; body: L10n }; result: { title: L10n; body: L10n } };
    'send-who': { params: { audience: Audience }; result: Audience };
    /** `at: null` = now. */
    'send-when': { params: { at: Iso | null }; result: { at: Iso | null } };
    'send-where': { params: { link: BroadcastLink; name: string }; result: { link: BroadcastLink; name: string } };
    'send-one': { params: { broadcastId: Id }; result: undefined };
    'stand-one': { params: { orderId: Id }; result: undefined };
  }
}

export default defineFeature({
  routes: { 'admin.send': () => import('./Send'), 'admin.broadcasts': () => import('./Broadcasts'), 'admin.stands': () => import('./Stands') },
  sheets: {
    'send-text': () => import('./TextSheet'),
    'send-who': () => import('./WhoSheet'),
    'send-when': () => import('./WhenSheet'),
    'send-where': () => import('./WhereSheet'),
    'send-one': () => import('./BroadcastSheet'),
    'stand-one': () => import('./StandSheet'),
  },
});
