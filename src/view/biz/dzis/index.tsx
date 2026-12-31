import { defineFeature, type RouteName } from '../../shell/routes';

declare module '../../shell/sheets' {
  interface SheetMap {
    /** Which of my venues the business world is about. */
    'biz-venues': { params: Record<never, never>; result: void };
    /** „?” of a screen of the firm: `helpOf(screen)` in a few sentences. */
    'biz-help': { params: { screen: RouteName }; result: void };
    /** Three to five notes about the tabs this person has. */
    'biz-tour': { params: Record<never, never>; result: void };
  }
}

export default defineFeature({
  routes: { 'biz.today': () => import('./Today') },
  sheets: { 'biz-venues': () => import('./Venues'), 'biz-help': () => import('./HelpSheet'), 'biz-tour': () => import('./Tour') },
});
