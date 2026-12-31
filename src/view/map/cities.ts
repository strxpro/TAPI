import type { LatLng } from '../api/contract';
import type { City } from './types';

/** What the map has to know about a town. Any `Town` of the contract will do. */
export interface TownAt extends LatLng {
  id: string;
  people?: number;
}

/** The towns with a map of their own (src/view/assets/mapy): the exact middle and the width of the river. Written by hand, also in tools/mapy. */
const KNOWN: Record<string, Pick<City, 'center' | 'zoom' | 'riverM'>> = {
  'pl-krakow': { center: { lat: 50.0565, lng: 19.9415 }, zoom: 13.6, riverM: 95 },
  'pl-skoczow': { center: { lat: 49.8012, lng: 18.7885 }, zoom: 14.8, riverM: 34 },
  'pl-cieszyn': { center: { lat: 49.7487, lng: 18.63 }, zoom: 14.6, riverM: 34 },
  'pl-pszczyna': { center: { lat: 49.9783, lng: 18.9418 }, zoom: 14.6, riverM: 12 },
  'it-bologna': { center: { lat: 44.494, lng: 11.3435 }, zoom: 14, riverM: 12 },
  'it-santa-teresa-gallura': { center: { lat: 41.2405, lng: 9.1885 }, zoom: 14.8, riverM: 12 },
};
/** How far the map goes from the middle, degrees: about 13 km north and 20 km to the side. */
const NORTH = 0.12;
const EAST = 0.28;

const made = new Map<string, City>();
/** The same object for the same town, so it may stand in the dependencies of an effect. */
export function cityOf(town: TownAt): City {
  const key = `${town.id} ${town.lat} ${town.lng}`;
  const ready = made.get(key);
  if (ready) return ready;
  const people = town.people ?? 0;
  const { center, zoom, riverM } = KNOWN[town.id] ?? { center: { lat: town.lat, lng: town.lng }, zoom: people > 200_000 ? 13.4 : people > 40_000 ? 14 : 14.6, riverM: 30 };
  const city: City = {
    id: town.id, center, zoom, riverM, minZoom: 10, maxZoom: 19,
    bounds: { south: center.lat - NORTH, west: center.lng - EAST, north: center.lat + NORTH, east: center.lng + EAST },
  };
  made.set(key, city);
  return city;
}

export const KRAKOW: City = cityOf({ id: 'pl-krakow', lat: 50.06, lng: 19.94 });
