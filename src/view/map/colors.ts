import { mix } from '../theme/tokens';

/** Everything the map paints on its canvas. Pins and labels are HTML: custom properties in map.css. */
export interface MapColors {
  land: string;
  /** Parks and gardens in full; meadows, woods and banks more quietly. */
  park: string;
  meadow: string;
  /** Beaches. */
  sand: string;
  /** The river, the darker line of its banks and the light that runs along the middle of it. */
  water: string;
  bank: string;
  shine: string;
  /** A house: the side one sees from the south, and three roofs, so that a street is never one block. */
  wall: string;
  roofs: readonly [string, string, string];
  /** Motorways and main roads, then ordinary streets, then paths and squares for walking. */
  roadMain: string;
  roadStreet: string;
  roadPath: string;
  /** The thin edge of roads. The same as `land` = no edge. */
  roadEdge: string;
  rail: string;
  /** Names of districts, of streets, of water, and what lies behind the names (behind those of water: the water itself). */
  labelDistrict: string;
  labelStreet: string;
  labelWater: string;
  labelHalo: string;
  waterHalo: string;
  /** The ice over everything that is still to be found: the plate, its cracks and the side one sees where it ends. */
  fog: string;
  crack: string;
  iceSide: string;
  /** Steps of the guest. */
  trail: string;
  route: string;
  routeEdge: string;
}

/**
 * Kraków on fresh paper: a living river, the green ring of Planty, warm houses with a side to them. The ice over
 * the rest is cold and blue, so that one look tells what has been found. At night the roofs turn violet and the walls under them glow
 * like lit windows; never black. Letters keep 4.5 : 1 on every one of these fields: map.test.ts.
 */
export const GUEST_LIGHT: MapColors = {
  land: '#e9f7e1',
  park: '#9de07c',
  meadow: '#c9efb4',
  sand: '#ffe7a0',
  water: '#4db8ff',
  bank: '#2f9be6',
  shine: '#8ad3ff',
  wall: '#ee8a63',
  roofs: ['#ffc59c', '#ffdc9a', '#ffb29a'],
  roadMain: '#ffffff',
  roadStreet: '#ffffff',
  roadPath: '#f8fdf4',
  roadEdge: '#d3ebc6',
  rail: '#b9d3ae',
  labelDistrict: '#10241f',
  labelStreet: '#2c463e',
  labelWater: '#052f52',
  labelHalo: '#ffffff',
  waterHalo: '#8ad3ff',
  fog: '#a9d0f2',
  crack: '#ffffff',
  iceSide: '#2f78b8',
  trail: '#2c36f0',
  route: '#10241f',
  routeEdge: '#ffffff',
};

export const GUEST_DARK: MapColors = {
  land: '#1a2946',
  park: '#1f6a4c',
  meadow: '#1c4a48',
  sand: '#7a6a4e',
  water: '#1a5fa8',
  bank: '#16477e',
  shine: '#2a75be',
  wall: '#d98a48',
  roofs: ['#4b4a86', '#5c4f8e', '#414680'],
  roadMain: '#5a6c9c',
  roadStreet: '#3a4a74',
  roadPath: '#2b3a5e',
  roadEdge: '#15213a',
  rail: '#435585',
  labelDistrict: '#f1f7ff',
  labelStreet: '#dbe8ff',
  labelWater: '#ffffff',
  labelHalo: '#111c33',
  waterHalo: '#16477e',
  fog: '#4a6ea9',
  crack: '#a9cbff',
  iceSide: '#14213f',
  trail: '#8ff0c4',
  route: '#ffe27a',
  routeEdge: '#111c33',
};

/** How much of the city the ice hides: its colours go out, its streets and houses can still be found. */
export const VEIL = { light: 0.7, dark: 0.68 } as const;

/** What stands there before the first street is drawn: the land, seen through the ice when there is any. */
export function groundUnder({ land, fog }: MapColors, fogOpacity: number | null): string {
  return fogOpacity === null || fogOpacity <= 0 ? land : mix(land, fog, fogOpacity);
}
