import { KRAKOW_OUTLINE } from './outline';
import type { City } from './types';

export const KRAKOW: City = {
  center: { lat: 50.0565, lng: 19.9415 },
  zoom: 13.6,
  minZoom: 10,
  maxZoom: 19,
  bounds: { south: 49.93, west: 19.68, north: 50.17, east: 20.27 },
  outline: KRAKOW_OUTLINE,
};
