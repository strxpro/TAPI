import { defineFeature } from '../../shell/routes';

declare module '../../shell/sheets' {
  interface SheetMap {
    /** What holding the arrow offers. `first` = there is no step to go back to. */
    'start-back': { params: { first: boolean }; result: 'step' | 'clear' | 'out' };
  }
}

export default defineFeature({
  routes: { 'biz.start': () => import('./Start') },
  sheets: { 'start-back': () => import('./Back') },
});
