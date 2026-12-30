import { defineFeature } from '../../shell/routes';

declare module '../../shell/sheets' {
  interface SheetMap {
    'biz-law': { params: Record<never, never>; result: void };
  }
}

export default defineFeature({
  routes: { 'biz.start': () => import('./Start') },
  sheets: { 'biz-law': () => import('./Law') },
});
