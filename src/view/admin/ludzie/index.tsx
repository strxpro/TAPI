import type { Id } from '../../api/contract';
import { defineFeature } from '../../shell/routes';

declare module '../../shell/sheets' {
  interface SheetMap {
    /** Clear name and e-mail, only while the sheet is open. */
    'person-reveal': { params: { personId: Id; name: string }; result: void };
    'person-points': { params: { personId: Id; name: string; balance: number }; result: true };
    'person-block': { params: { personId: Id; name: string }; result: true };
    'person-role': { params: { personId: Id; name: string; isAdmin: boolean }; result: true };
  }
}

export default defineFeature({
  routes: {
    'admin.people': () => import('./People'),
    'admin.person': () => import('./Person'),
  },
  sheets: {
    'person-reveal': () => import('./Reveal'),
    'person-points': () => import('./Points'),
    'person-block': () => import('./Blocking'),
    'person-role': () => import('./Role'),
  },
});
