import type { Id } from '../../api/contract';
import { defineFeature } from '../../shell/routes';

declare module '../../shell/sheets' {
  interface SheetMap {
    /** Everything known about one matter. `later`: decide about it at the end. */
    'admin-matter': { params: { itemId: Id }; result: 'later' };
    /** A reason in the admin's own words. */
    'admin-words': { params: { title: string; send: string }; result: string };
  }
}

export default defineFeature({
  routes: { 'admin.queue': () => import('./Queue') },
  sheets: { 'admin-matter': () => import('./Matter'), 'admin-words': () => import('./OwnWords') },
});
