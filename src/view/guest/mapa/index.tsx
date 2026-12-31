import type { Id, LatLng } from '../../api/contract';
import { preloadMap } from '../../map';
import { afterCalm } from '../../shell/calm';
import { defineFeature } from '../../shell/routes';
import type { Filter } from './places';

declare module '../../shell/sheets' {
  interface SheetMap {
    /** Why the phone will ask for the location; `off`: it said no before, the settings are the only way. */
    where: { params: { off: boolean }; result: true };
    /** On foot, by bike, by car or by tram, in the maps of the phone, or the direction on our own map. */
    way: { params: LatLng & { name: string; distanceM: number | null }; result: void };
    /** „Twoja mapa”: how much of the town is out of the ice. A place or a district is an answer: the map goes there. */
    uncovered: { params: Record<never, never>; result: { district?: string; venueId?: Id; /** The path of my walks has been wiped. */ forget?: true } };
    'map-filters': { params: { filter: Filter }; result: Filter };
    /** Friends who say they are somewhere now. The answer: whose place the map should show. */
    'map-friends': { params: Record<never, never>; result: { venueId: Id } };
  }
}

// The map is the heaviest thing in the app. It wakes up once the first screen has long been standing.
afterCalm(() => (typeof requestIdleCallback === 'function' ? requestIdleCallback(preloadMap, { timeout: 4000 }) : preloadMap()), 2000);

export default defineFeature({
  routes: { 'guest.map': () => import('./Map') },
  sheets: {
    where: () => import('./Where'), way: () => import('./Way'), uncovered: () => import('./Uncovered'),
    'map-filters': () => import('./Filters'), 'map-friends': () => import('./People'),
  },
});
