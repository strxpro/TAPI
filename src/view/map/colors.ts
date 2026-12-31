import { mix } from '../theme/tokens';

/** Everything the map paints on its canvas. Pins and labels are HTML: custom properties in map.css. */
export interface MapColors {
  land: string;
  /** Parks and gardens in full; meadows, woods and banks more quietly. */
  park: string;
  meadow: string;
  /** The river, the darker line of its banks and the light that runs along the middle of it. */
  water: string;
  bank: string;
  shine: string;
  /** A house: the side one sees from the south, and three roofs, so that a street is never one block. */
  wall: string;
  roofs: readonly [string, string, string];
  /** What towers over the roofs: churches, the castle. Only in the drawing. */
  tower: string;
  /** Motorways and main roads, then ordinary streets, then paths and squares for walking. */
  roadMain: string;
  roadStreet: string;
  roadPath: string;
  /** The thin edge of roads. The same as `land` = no edge. */
  roadEdge: string;
  rail: string;
  border: string;
  /** Names of districts, of streets, of water, and what lies behind the names. */
  labelDistrict: string;
  labelStreet: string;
  labelWater: string;
  labelHalo: string;
  /** The mist over everything that is still to be found. */
  fog: string;
  route: string;
  routeEdge: string;
}

/**
 * Kraków on fresh paper: a living river, the green ring of Planty, warm houses with a side to them. The mist is
 * light and lets the city through, as if it were waiting. At night the roofs turn violet and the walls under them glow
 * like lit windows; never black. Letters keep 4.5 : 1 on every one of these fields: map.test.ts.
 */
export const GUEST_LIGHT: MapColors = {
  land: '#e9f7e1',
  park: '#9de07c',
  meadow: '#c9efb4',
  water: '#4db8ff',
  bank: '#2f9be6',
  shine: '#8ad3ff',
  wall: '#ee8a63',
  roofs: ['#ffc59c', '#ffdc9a', '#ffb29a'],
  tower: '#ff9e78',
  roadMain: '#ffffff',
  roadStreet: '#ffffff',
  roadPath: '#f8fdf4',
  roadEdge: '#d3ebc6',
  rail: '#b9d3ae',
  border: '#a9cf9b',
  labelDistrict: '#10241f',
  labelStreet: '#2c463e',
  labelWater: '#052f52',
  labelHalo: '#ffffff',
  fog: '#f7fdf9',
  route: '#10241f',
  routeEdge: '#ffffff',
};

export const GUEST_DARK: MapColors = {
  land: '#1a2946',
  park: '#1f6a4c',
  meadow: '#1c4a48',
  water: '#1a5fa8',
  bank: '#16477e',
  shine: '#2a75be',
  wall: '#d98a48',
  roofs: ['#4b4a86', '#5c4f8e', '#414680'],
  tower: '#8d6fb8',
  roadMain: '#5a6c9c',
  roadStreet: '#3a4a74',
  roadPath: '#2b3a5e',
  roadEdge: '#15213a',
  rail: '#435585',
  border: '#4a5c8a',
  labelDistrict: '#f1f7ff',
  labelStreet: '#dbe8ff',
  labelWater: '#ffffff',
  labelHalo: '#111c33',
  fog: '#24345a',
  route: '#ffe27a',
  routeEdge: '#111c33',
};

/** How much of the city the mist hides: enough to see where one has been, never so much that the streets are gone. */
export const VEIL = { light: 0.58, dark: 0.6 } as const;

/** What stands there before the first street is drawn: the land, seen through the mist when there is any. */
export function groundUnder({ land, fog }: MapColors, fogOpacity: number | null): string {
  return fogOpacity === null || fogOpacity <= 0 ? land : mix(land, fog, fogOpacity);
}
