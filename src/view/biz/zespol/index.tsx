import type { Id } from '../../api/contract';
import { defineFeature } from '../../shell/routes';

declare module '../../shell/sheets' {
  interface SheetMap {
    'biz-member': { params: { memberId: Id }; result: void };
    'biz-invite': { params: { inviteId: Id }; result: void };
  }
}

export default defineFeature({
  routes: { 'biz.team': () => import('./Team') },
  sheets: { 'biz-member': () => import('./Member'), 'biz-invite': () => import('./InviteCode') },
});
