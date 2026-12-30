import type { LatLng } from '../../api/contract';
import { defineFeature } from '../../shell/routes';

declare module '../../shell/sheets' {
  interface SheetMap {
    /** The map under a pin that stands still. `at: null` = no pin yet. */
    'city-pin': { params: { at: LatLng | null }; result: LatLng };
  }
}

export default defineFeature({
  routes: {
    'admin.events': () => import('./Events'),
    'admin.event-edit': () => import('./EventEdit'),
    'admin.spots': () => import('./Spots'),
    'admin.spot-edit': () => import('./SpotEdit'),
  },
  sheets: { 'city-pin': () => import('./Pin') },
});
