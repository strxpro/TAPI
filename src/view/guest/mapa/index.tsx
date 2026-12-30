import type { LatLng } from '../../api/contract';
import { preloadMap } from '../../map';
import { defineFeature } from '../../shell/routes';

declare module '../../shell/sheets' {
  interface SheetMap {
    /** Why the phone will ask for the location; `off`: it said no before, the settings are the only way. */
    where: { params: { off: boolean }; result: true };
    /** On foot, by car, by bike or by tram. The way itself is drawn by the maps of the phone. */
    way: { params: LatLng & { name: string; distanceM: number | null }; result: void };
    /** „Odkryta mapa”: how much of the city is out of the fog. A district is an answer: the map goes there. */
    uncovered: { params: Record<never, never>; result: { district: string } };
  }
}

// The map is the heaviest thing in the app. It wakes up once the first screen has long been standing.
setTimeout(() => (typeof requestIdleCallback === 'function' ? requestIdleCallback(preloadMap, { timeout: 4000 }) : preloadMap()), 3500);

export default defineFeature({
  routes: { 'guest.map': () => import('./Map') },
  sheets: { where: () => import('./Where'), way: () => import('./Way'), uncovered: () => import('./Uncovered') },
});
