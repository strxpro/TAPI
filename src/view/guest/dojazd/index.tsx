import type { Id, LatLng } from '../../api/contract';
import { defineFeature } from '../../shell/routes';
import type { Going } from '../mapa/going';

declare module '../../shell/routes' {
  interface RouteParams {
    /** The way through the streets of the town, seen from behind the ball. */
    'guest.guide': Going;
  }
}
declare module '../../shell/sheets' {
  interface SheetMap {
    /** „Jak tam dotrzesz?”: on foot, by bike, by car or by tram; here or in the maps of the phone. `person`: they said „Jestem tu” there. */
    way: { params: LatLng & { name: string; distanceM: number | null; person?: { id: Id; name: string } }; result: void };
  }
}

export default defineFeature({
  routes: { 'guest.guide': () => import('./Guide') },
  sheets: { way: () => import('./Jak') },
});
