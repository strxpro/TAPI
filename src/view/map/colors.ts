import { mix } from '../theme/tokens';

/** Everything the map paints on its canvas. Pins and labels are HTML: custom properties in map.css. */
export interface MapColors {
  land: string;
  water: string;
  park: string;
  building: string;
  /** Motorways and main roads, then ordinary streets, then paths and squares for walking. */
  roadMain: string;
  roadStreet: string;
  roadPath: string;
  /** The thin edge of roads. The same as `land` = no edge. */
  roadEdge: string;
  rail: string;
  /** Names of districts, of streets, of water, and what lies behind the names of streets. */
  labelDistrict: string;
  labelStreet: string;
  labelWater: string;
  labelHalo: string;
  /** One flat block over everything that is still to be found. */
  fog: string;
  route: string;
  routeEdge: string;
}

/**
 * The paper of docs/DESIGN.md seen from above: white streets on warm paper, quiet green and water, and a warm
 * grey veil over what is still to be found. At night the same with the light turned off.
 */
export const GUEST_LIGHT: MapColors = {
  land: '#f1eee7',
  water: '#c9dadf',
  park: '#d9e5d6',
  building: '#e8e4da',
  roadMain: '#ffffff',
  roadStreet: '#ffffff',
  roadPath: '#f8f6f1',
  roadEdge: '#e0dbd0',
  rail: '#d6d1c5',
  labelDistrict: '#16181c',
  labelStreet: '#5c5f65',
  labelWater: '#4f6c77',
  labelHalo: '#fbfaf7',
  fog: '#8f8f8d',
  route: '#1f5a46',
  routeEdge: '#ffffff',
};

export const GUEST_DARK: MapColors = {
  land: '#1d2025',
  water: '#152730',
  park: '#1c2b26',
  building: '#252a30',
  roadMain: '#3a4048',
  roadStreet: '#30353c',
  roadPath: '#282c32',
  roadEdge: '#17191d',
  rail: '#2b2f36',
  labelDistrict: '#edece8',
  labelStreet: '#a3a6ac',
  labelWater: '#86a5b1',
  labelHalo: '#14161a',
  fog: '#090b0e',
  route: '#57c39f',
  routeEdge: '#14161a',
};

/** What stands there before the first street is drawn: the land, seen through the fog when there is any. */
export function groundUnder({ land, fog }: MapColors, fogOpacity: number | null): string {
  return fogOpacity === null || fogOpacity <= 0 ? land : mix(land, fog, fogOpacity);
}
