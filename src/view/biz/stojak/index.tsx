import type { Id, StandDesign } from '../../api/contract';
import { defineFeature } from '../../shell/routes';

declare module '../../shell/sheets' {
  interface SheetMap {
    /** Orders a stand. Answers true once TAPI really has the order. */
    'stand-order': { params: { color: StandDesign['color'] }; result: true };
    /** One code: big, to send as a picture, to change when it got lost. */
    'stand-code': { params: { standId: Id }; result: void };
  }
}

export default defineFeature({
  routes: { 'biz.stands': () => import('./Stands') },
  sheets: { 'stand-order': () => import('./Order'), 'stand-code': () => import('./Code') },
});
