import { defineFeature } from '../../shell/routes';

declare module '../../shell/sheets' {
  interface SheetMap {
    /** Which of my venues the business world is about. */
    'biz-venues': { params: Record<never, never>; result: void };
  }
}

export default defineFeature({
  routes: { 'biz.today': () => import('./Today') },
  sheets: { 'biz-venues': () => import('./Venues') },
});
